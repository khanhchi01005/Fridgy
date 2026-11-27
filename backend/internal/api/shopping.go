package api

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"tulanhchung/internal/logic"
	"tulanhchung/internal/store"
)

type partner struct {
	ID           string           `json:"id"`
	Name         string           `json:"name"`
	ETA          string           `json:"eta"`
	DefaultPrice int64            `json:"-"`
	Prices       map[string]int64 `json:"-"`
}

// Hai "đối tác" giả lập với bảng giá cố định (F7).
var partners = []partner{
	{ID: "A", Name: "Đối tác A", ETA: "Giao trong 30 phút", DefaultPrice: 20000, Prices: map[string]int64{
		"hành lá": 5000, "sữa tươi 1l": 32000, "nước mắm": 40000, "thịt băm": 75000, "hành tím": 20000,
	}},
	{ID: "B", Name: "Đối tác B", ETA: "Giao trong 2 giờ", DefaultPrice: 21000, Prices: map[string]int64{
		"hành lá": 6000, "sữa tươi 1l": 34000, "nước mắm": 42000, "thịt băm": 78000, "hành tím": 19000,
	}},
}

func (p partner) price(name string) int64 {
	if v, ok := p.Prices[strings.ToLower(strings.TrimSpace(name))]; ok {
		return v
	}
	return p.DefaultPrice
}

type partnerQuote struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	ETA   string `json:"eta"`
	Total int64  `json:"total"`
	Count int    `json:"count"`
}

func quotes(items []store.ShoppingItem) []partnerQuote {
	var out []partnerQuote
	for _, p := range partners {
		q := partnerQuote{ID: p.ID, Name: p.Name, ETA: p.ETA}
		for _, it := range items {
			if !it.Bought {
				q.Total += p.price(it.Name)
				q.Count++
			}
		}
		out = append(out, q)
	}
	return out
}

func (s *Server) shoppingItems(db *gorm.DB, room uint) []store.ShoppingItem {
	var items []store.ShoppingItem
	db.Where("room_id = ?", room).Order("bought, created_at, id").Find(&items)
	return items
}

func (s *Server) handleShopping(w http.ResponseWriter, r *http.Request) {
	items := s.shoppingItems(s.DB, roomID(r))
	writeJSON(w, 200, map[string]any{"items": items, "partners": quotes(items)})
}

func (s *Server) handleAddShopping(w http.ResponseWriter, r *http.Request) {
	var body struct{ Name, Quantity string }
	if err := readJSON(r, &body); err != nil || strings.TrimSpace(body.Name) == "" {
		writeErr(w, 400, "Hãy nhập tên món")
		return
	}
	var u store.User
	s.DB.First(&u, userID(r))
	it := store.ShoppingItem{RoomID: roomID(r), Name: strings.TrimSpace(body.Name), Quantity: strings.TrimSpace(body.Quantity),
		Source: u.Name + " thêm", AddedBy: u.ID, CreatedAt: s.Now()}
	if err := s.DB.Create(&it).Error; err != nil {
		writeErr(w, 500, "Không thêm được")
		return
	}
	writeJSON(w, 201, it)
}

func (s *Server) handlePatchShopping(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Bought *bool `json:"bought"`
	}
	if err := readJSON(r, &body); err != nil || body.Bought == nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	res := s.DB.Model(&store.ShoppingItem{}).Where("id = ? AND room_id = ?", parseID(chi.URLParam(r, "shopID")), roomID(r)).Update("bought", *body.Bought)
	if res.RowsAffected == 0 {
		writeErr(w, 404, "Không tìm thấy món")
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleOrder(w http.ResponseWriter, r *http.Request) {
	var body struct {
		PartnerID string `json:"partnerId"`
	}
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	var p *partner
	for i := range partners {
		if partners[i].ID == body.PartnerID {
			p = &partners[i]
		}
	}
	if p == nil {
		writeErr(w, 404, "Không tìm thấy đối tác")
		return
	}
	room, me := roomID(r), userID(r)
	var exp *store.Expense
	var count int
	err := s.DB.Transaction(func(tx *gorm.DB) error {
		var pending []store.ShoppingItem
		tx.Where("room_id = ? AND bought = ?", room, false).Find(&pending)
		if len(pending) == 0 {
			return fmt.Errorf("Danh sách đi chợ đang trống")
		}
		var total int64
		var ids []uint
		for _, it := range pending {
			total += p.price(it.Name)
			ids = append(ids, it.ID)
		}
		count = len(pending)
		var err error
		exp, err = store.CreateExpense(tx, room, me, fmt.Sprintf("Đặt online qua %s (%d món)", p.Name, count), total, "order", "", s.Now(),
			logic.EqualShares(total, memberIDs(s.members(room)), me))
		if err != nil {
			return err
		}
		return tx.Model(&store.ShoppingItem{}).Where("id IN ?", ids).Update("bought", true).Error
	})
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 201, map[string]any{"expense": exp, "count": count, "partner": p.Name})
}
