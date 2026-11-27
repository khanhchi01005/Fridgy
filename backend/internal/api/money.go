package api

import (
	"fmt"
	"math"
	"net/http"
	"strings"
	"time"

	"gorm.io/gorm"

	"tulanhchung/internal/logic"
	"tulanhchung/internal/store"
)

// balances: bᵢ = đã trả − phần phải chịu + đã chuyển đi − đã nhận.
func balances(db *gorm.DB, room uint, ids []uint) (paid, bal map[uint]int64, total int64, allEqual bool) {
	paid, bal = map[uint]int64{}, map[uint]int64{}
	for _, id := range ids {
		paid[id], bal[id] = 0, 0
	}
	var exps []store.Expense
	db.Preload("Shares").Where("room_id = ?", room).Find(&exps)
	allEqual = true
	n := len(ids)
	for _, e := range exps {
		total += e.Amount
		paid[e.PayerID] += e.Amount
		bal[e.PayerID] += e.Amount
		var mn, mx int64 = math.MaxInt64, 0
		for _, sh := range e.Shares {
			bal[sh.UserID] -= sh.Amount
			if sh.Amount < mn {
				mn = sh.Amount
			}
			if sh.Amount > mx {
				mx = sh.Amount
			}
		}
		if len(e.Shares) != n || mx-mn > 1000 {
			allEqual = false
		}
	}
	var sets []store.Settlement
	db.Where("room_id = ?", room).Find(&sets)
	for _, st := range sets {
		bal[st.FromUser] += st.Amount
		bal[st.ToUser] -= st.Amount
	}
	return
}

func (s *Server) handleBalances(w http.ResponseWriter, r *http.Request) {
	room := roomID(r)
	users := s.members(room)
	ids := memberIDs(users)
	paid, bal, total, allEqual := balances(s.DB, room, ids)
	type row struct {
		memberOut
		Paid    int64 `json:"paid"`
		Balance int64 `json:"balance"`
	}
	var rows []row
	for _, u := range users {
		rows = append(rows, row{memberOut{u.ID, u.Name, u.AvatarColor}, paid[u.ID], bal[u.ID]})
	}
	month := 0
	if t, err := time.Parse(logic.DateLayout, s.Today()); err == nil {
		month = int(t.Month())
	}
	out := map[string]any{"month": month, "total": total, "members": rows, "transfers": logic.MinTransfers(bal)}
	if allEqual && len(ids) > 0 {
		out["perPerson"] = int64(math.Round(float64(total)/float64(len(ids))/1000) * 1000)
	}
	writeJSON(w, 200, out)
}

func (s *Server) handleListExpenses(w http.ResponseWriter, r *http.Request) {
	var exps []store.Expense
	s.DB.Preload("Shares").Where("room_id = ?", roomID(r)).Order("created_at DESC, id DESC").Find(&exps)
	var sets []store.Settlement
	s.DB.Where("room_id = ?", roomID(r)).Order("created_at DESC, id DESC").Find(&sets)
	writeJSON(w, 200, map[string]any{"expenses": exps, "settlements": sets})
}

func (s *Server) handleAddExpense(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Description string          `json:"description"`
		Amount      int64           `json:"amount"`
		PayerID     uint            `json:"payerId"`
		Mode        string          `json:"mode"` // equal | custom
		Participant []uint          `json:"participants"`
		Shares      map[uint]int64  `json:"shares"`
		ReceiptURL  string          `json:"receiptUrl"`
	}
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	room, me := roomID(r), userID(r)
	body.Description = strings.TrimSpace(body.Description)
	if body.Description == "" || body.Amount <= 0 {
		writeErr(w, 400, "Cần mô tả và số tiền lớn hơn 0")
		return
	}
	if body.PayerID == 0 {
		body.PayerID = me
	}
	if !s.isMember(room, body.PayerID) {
		writeErr(w, 400, "Người trả không thuộc phòng")
		return
	}
	var shares map[uint]int64
	if body.Mode == "custom" {
		var sum int64
		shares = map[uint]int64{}
		for u, a := range body.Shares {
			if a < 0 || !s.isMember(room, u) {
				writeErr(w, 400, "Phần chia không hợp lệ")
				return
			}
			if a > 0 {
				shares[u] = a
				sum += a
			}
		}
		if sum != body.Amount {
			writeErr(w, 400, fmt.Sprintf("Tổng các phần (%d) phải bằng số tiền (%d)", sum, body.Amount))
			return
		}
	} else {
		parts := body.Participant
		if len(parts) == 0 {
			parts = memberIDs(s.members(room))
		}
		for _, p := range parts {
			if !s.isMember(room, p) {
				writeErr(w, 400, "Người chia không thuộc phòng")
				return
			}
		}
		shares = logic.EqualShares(body.Amount, parts, body.PayerID)
	}
	e, err := store.CreateExpense(s.DB, room, body.PayerID, body.Description, body.Amount, "manual", body.ReceiptURL, s.Now(), shares)
	if err != nil {
		writeErr(w, 500, "Không lưu được khoản chi")
		return
	}
	writeJSON(w, 201, e)
}

func (s *Server) handleSettle(w http.ResponseWriter, r *http.Request) {
	var body struct {
		From   uint  `json:"from"`
		To     uint  `json:"to"`
		Amount int64 `json:"amount"`
	}
	if err := readJSON(r, &body); err != nil || body.Amount <= 0 || body.From == body.To {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	room := roomID(r)
	if !s.isMember(room, body.From) || !s.isMember(room, body.To) {
		writeErr(w, 400, "Người chuyển/nhận không thuộc phòng")
		return
	}
	st := store.Settlement{RoomID: room, FromUser: body.From, ToUser: body.To, Amount: body.Amount, CreatedAt: s.Now()}
	if err := s.DB.Create(&st).Error; err != nil {
		writeErr(w, 500, "Không ghi nhận được")
		return
	}
	writeJSON(w, 201, st)
}
