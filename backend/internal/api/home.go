package api

import (
	"fmt"
	"net/http"
	"sort"
	"strings"

	"tulanhchung/internal/logic"
	"tulanhchung/internal/store"
)

func formatVND(v int64) string {
	neg := v < 0
	if neg {
		v = -v
	}
	s := fmt.Sprint(v)
	var b strings.Builder
	for i, c := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteByte('.')
		}
		b.WriteRune(c)
	}
	out := b.String() + "đ"
	if neg {
		out = "−" + out
	}
	return out
}

func (s *Server) handleHome(w http.ResponseWriter, r *http.Request) {
	me, room := userID(r), roomID(r)
	var rm store.Room
	s.DB.First(&rm, room)
	users := s.members(room)
	today := s.Today()

	var itemCount, expiring int64
	s.DB.Model(&store.FridgeItem{}).Where("room_id = ? AND status = ?", room, "active").Count(&itemCount)
	s.DB.Model(&store.FridgeItem{}).Where("room_id = ? AND status = ? AND (owner_id IS NULL OR owner_id = ?) AND expires_on <= ?",
		room, "active", me, logic.AddDays(today, 3)).Count(&expiring)

	_, bal, _, _ := balances(s.DB, room, memberIDs(users))
	meal := mealByHour()
	m := s.buildMenu(s.DB, room, []uint{me}, me, meal, 0)
	var dish any
	if len(m.Dishes) > 0 {
		dish = m.Dishes[0]
	}
	writeJSON(w, 200, map[string]any{
		"room": rm, "members": memberList(users), "itemCount": itemCount, "expiringCount": expiring,
		"myBalance": bal[me], "meal": meal, "suggestion": dish, "menu": m, "today": today,
	})
}

type alertOut struct {
	ID       string `json:"id"`
	Type     string `json:"type"` // red | yellow | blue | green
	Title    string `json:"title"`
	Body     string `json:"body"`
	RecipeID uint   `json:"recipeId,omitempty"`
	ItemID   uint   `json:"itemId,omitempty"`
}

type challengeDay struct {
	Date      string `json:"date"`
	Discarded int    `json:"discarded"`
	OK        bool   `json:"ok"`
}

// challenge (F8): thanh 7 ngày, ngày "đạt" khi không có món nào bị đánh dấu "Đã bỏ".
func (s *Server) challenge(room uint) []challengeDay {
	today := s.Today()
	from := logic.AddDays(today, -6)
	var items []store.FridgeItem
	s.DB.Where("room_id = ? AND status = ? AND status_on >= ? AND status_on <= ?", room, "discarded", from, today).Find(&items)
	cnt := map[string]int{}
	for _, it := range items {
		cnt[it.StatusOn]++
	}
	var out []challengeDay
	for i := 6; i >= 0; i-- {
		d := logic.AddDays(today, -i)
		out = append(out, challengeDay{Date: d, Discarded: cnt[d], OK: cnt[d] == 0})
	}
	return out
}

func (s *Server) handleAlerts(w http.ResponseWriter, r *http.Request) {
	me, room := userID(r), roomID(r)
	today := s.Today()
	var items []store.FridgeItem
	s.DB.Where("room_id = ? AND status = ? AND (owner_id IS NULL OR owner_id = ?) AND expires_on <= ?", room, "active", me, logic.AddDays(today, 3)).
		Order("expires_on, id").Find(&items)

	// Món nấu được cho từng nguyên liệu sắp hết hạn: xếp hạng toàn bộ món đã duyệt với kho của mình.
	recs, lrecs := s.approvedRecipes(s.DB)
	byID := map[uint]store.Recipe{}
	for _, rc := range recs {
		byID[rc.ID] = rc
	}
	ranked := logic.Rank(lrecs, toInventory(availableItems(s.DB, room, []uint{me}, today), today), "")

	var out []alertOut
	for _, it := range items {
		d := logic.DaysUntil(today, it.ExpiresOn)
		a := alertOut{ID: fmt.Sprintf("item-%d-%s", it.ID, it.ExpiresOn), ItemID: it.ID}
		switch {
		case d < 0:
			a.Type, a.Title, a.Body = "red", it.Name+" đã hết hạn", "Kiểm tra và đánh dấu “Đã bỏ” nếu hỏng"
		case d <= 1:
			when := "ngày mai"
			if d == 0 {
				when = "hôm nay"
			}
			a.Type, a.Title = "red", fmt.Sprintf("%s sẽ hết hạn vào %s", it.Name, when)
			a.Body = "Dùng sớm để không lãng phí"
			if it.CatalogID != nil {
				for _, sc := range ranked {
					uses := false
					for _, ing := range sc.Recipe.Ingredients {
						if ing.CatalogID == *it.CatalogID {
							uses = true
						}
					}
					if uses && sc.Complete {
						a.RecipeID = sc.Recipe.ID
						a.Body = "Nấu ngay: " + byID[sc.Recipe.ID].Name
						break
					}
				}
			}
		default:
			a.Type, a.Title, a.Body = "yellow", fmt.Sprintf("%s còn %d ngày", it.Name, d), "Nhớ lên kế hoạch dùng trong tuần"
		}
		out = append(out, a)
	}

	// Khoản chi mới liên quan đến mình (3 ngày gần nhất, người khác trả).
	users := map[uint]string{}
	for _, u := range s.members(room) {
		users[u.ID] = u.Name
	}
	var exps []store.Expense
	s.DB.Preload("Shares").Where("room_id = ? AND payer_id <> ?", room, me).Order("created_at DESC").Find(&exps)
	for _, e := range exps {
		day := e.CreatedAt.In(vnZone).Format(logic.DateLayout)
		if logic.DaysUntil(day, today) > 2 || day > today {
			continue
		}
		for _, sh := range e.Shares {
			if sh.UserID == me && sh.Amount > 0 {
				out = append(out, alertOut{ID: fmt.Sprintf("exp-%d", e.ID), Type: "blue",
					Title: fmt.Sprintf("%s thêm khoản chi %s", users[e.PayerID], formatVND(e.Amount)),
					Body:  fmt.Sprintf("%s · Phần của bạn %s", e.Description, formatVND(sh.Amount))})
			}
		}
	}

	ch := s.challenge(room)
	streak := 0
	for i := len(ch) - 1; i >= 0 && ch[i].OK; i-- {
		streak++
	}
	out = append(out, alertOut{ID: fmt.Sprintf("challenge-%s-%d", today, streak), Type: "green",
		Title: fmt.Sprintf("Thử thách “Tuần không lãng phí”: %d/7 ngày", streak),
		Body:  "Mỗi ngày không có món nào bị bỏ đi là một ngày đạt"})

	order := map[string]int{"red": 0, "yellow": 1, "blue": 2, "green": 3}
	sort.SliceStable(out, func(i, j int) bool { return order[out[i].Type] < order[out[j].Type] })
	writeJSON(w, 200, map[string]any{"alerts": out, "challenge": ch, "streak": streak, "today": today})
}
