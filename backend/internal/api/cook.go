package api

import (
	"fmt"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"tulanhchung/internal/logic"
	"tulanhchung/internal/store"
)

const freeSuggestionsPerDay = 3

// availableItems: đồ chung + đồ riêng của những người đang ăn cùng, còn hạn, đang dùng.
func availableItems(db *gorm.DB, room uint, eaters []uint, today string) []store.FridgeItem {
	var items []store.FridgeItem
	q := db.Where("room_id = ? AND status = ? AND quantity > 0 AND expires_on >= ?", room, "active", today)
	if len(eaters) > 0 {
		q = q.Where("(owner_id IS NULL OR owner_id IN ?)", eaters)
	} else {
		q = q.Where("owner_id IS NULL")
	}
	q.Order("expires_on, id").Find(&items)
	return items
}

func toInventory(items []store.FridgeItem, today string) logic.Inventory {
	inv := logic.Inventory{}
	for _, it := range items {
		if it.CatalogID == nil {
			continue
		}
		d := logic.DaysUntil(today, it.ExpiresOn)
		if d < 0 {
			continue
		}
		if cur, ok := inv[*it.CatalogID]; !ok || d < cur {
			inv[*it.CatalogID] = d
		}
	}
	return inv
}

func (s *Server) approvedRecipes(db *gorm.DB) ([]store.Recipe, []logic.Recipe) {
	var recs []store.Recipe
	db.Preload("Ingredients.Catalog").Where("status = ?", "approved").Order("id").Find(&recs)
	return recs, toLogicRecipes(recs)
}

func toLogicRecipes(recs []store.Recipe) []logic.Recipe {
	out := make([]logic.Recipe, 0, len(recs))
	for _, r := range recs {
		lr := logic.Recipe{ID: r.ID, Name: r.Name, Meals: strings.Split(r.Meals, ","), KcalPerServing: float64(r.KcalPerServing)}
		for _, ing := range r.Ingredients {
			lr.Ingredients = append(lr.Ingredients, logic.Ingredient{CatalogID: ing.CatalogID, Name: ing.Catalog.Name, Amount: ing.Amount,
				Unit: ing.Unit, Required: ing.Required, IsMain: ing.IsMain})
		}
		out = append(out, lr)
	}
	return out
}

// energyFor: năng lượng mục tiêu mỗi ngày E. Người chưa có hồ sơ dùng 2.000 kcal.
func (s *Server) energyFor(db *gorm.DB, user uint) (float64, bool) {
	var hp store.HealthProfile
	if err := db.Where("user_id = ?", user).First(&hp).Error; err != nil {
		return logic.DefaultEnergy, false
	}
	res := logic.ComputeHealth(healthInput(hp))
	return res.Target, true
}

func healthInput(hp store.HealthProfile) logic.HealthInput {
	return logic.HealthInput{HeightCm: hp.HeightCm, WeightKg: hp.WeightKg, Age: hp.Age, Sex: hp.Sex, ActivityLevel: hp.ActivityLevel, Goal: hp.Goal}
}

type eaterOut struct {
	ID         uint     `json:"id"`
	Name       string   `json:"name"`
	Color      string   `json:"color"`
	Kcal       int      `json:"kcal"`
	Servings   float64  `json:"servings"`
	HasProfile bool     `json:"hasProfile"`
	Target     *int     `json:"target,omitempty"` // chỉ trả cho chính người gọi
	Portion    string   `json:"portion,omitempty"`
	IsMe       bool     `json:"isMe"`
	energy     float64 // không xuất JSON
}

type ingOut struct {
	CatalogID uint    `json:"catalogId"`
	Name      string  `json:"name"`
	Icon      string  `json:"icon"`
	Required  bool    `json:"required"`
	Available bool    `json:"available"`
	Near      bool    `json:"near"`
	Days      int     `json:"days"`
	ExpiresOn string  `json:"expiresOn,omitempty"`
	Amount    float64 `json:"amount"`
	Unit      string  `json:"unit"`
	AmountText string `json:"amountText"`
	Staple    bool    `json:"staple"`
}

type dishOut struct {
	ID              uint           `json:"id"`
	Name            string         `json:"name"`
	Icon            string         `json:"icon"`
	ImageURL        string         `json:"imageUrl"`
	Minutes         int            `json:"minutes"`
	CostPerServing  int64          `json:"costPerServing"`
	KcalPerServing  int            `json:"kcalPerServing"`
	Score           int            `json:"score"`
	Complete        bool           `json:"complete"`
	MissingRequired int            `json:"missingRequired"`
	Reasons         []logic.Reason `json:"reasons"`
	Ingredients     []ingOut       `json:"ingredients"`
}

type menu struct {
	Meal     string     `json:"meal"`
	MenuKcal int        `json:"menuKcal"`
	Eaters   []eaterOut `json:"eaters"`
	Dishes   []dishOut  `json:"dishes"`
}

func (s *Server) eaters(db *gorm.DB, room uint, ids []uint, me uint, meal string, menuKcal float64) []eaterOut {
	users := s.members(room)
	set := map[uint]bool{}
	for _, id := range ids {
		set[id] = true
	}
	var out []eaterOut
	for _, u := range users {
		if !set[u.ID] {
			continue
		}
		e, has := s.energyFor(db, u.ID)
		me := u.ID == me
		eo := eaterOut{ID: u.ID, Name: u.Name, Color: u.AvatarColor, HasProfile: has, IsMe: me, energy: e}
		eo.Kcal = int(math.Round(logic.MealEnergy(e, meal)))
		eo.Servings = logic.Round(logic.Servings(logic.MealEnergy(e, meal), menuKcal), 2)
		if me && has {
			t := int(math.Round(e))
			eo.Target = &t
		}
		out = append(out, eo)
	}
	return out
}

// cleanEaters: chỉ giữ thành viên phòng; rỗng thì là chính người gọi.
func (s *Server) cleanEaters(room uint, ids []uint, me uint) []uint {
	valid := map[uint]bool{}
	for _, id := range memberIDs(s.members(room)) {
		valid[id] = true
	}
	var out []uint
	seen := map[uint]bool{}
	for _, id := range ids {
		if valid[id] && !seen[id] {
			out = append(out, id)
			seen[id] = true
		}
	}
	if len(out) == 0 {
		out = []uint{me}
	}
	sort.Slice(out, func(i, j int) bool { return out[i] < out[j] })
	return out
}

func validMeal(m string) string {
	switch m {
	case "breakfast", "lunch", "dinner":
		return m
	}
	return "dinner"
}

// mealByHour: bữa tiếp theo theo giờ hiện tại (cho Trang chủ).
func mealByHour() string {
	h := time.Now().In(vnZone).Hour()
	switch {
	case h < 10:
		return "breakfast"
	case h < 14:
		return "lunch"
	default:
		return "dinner"
	}
}

func formatQty(v float64, unit string) string {
	switch unit {
	case "g":
		if v >= 1000 {
			return logic.FormatNumber(logic.Round(v/1000, 2)) + " kg"
		}
	case "ml":
		if v >= 1000 {
			return logic.FormatNumber(logic.Round(v/1000, 2)) + " L"
		}
	}
	return logic.FormatNumber(logic.Round(v, 2)) + " " + unit
}

func (s *Server) buildMenu(db *gorm.DB, room uint, eaterIDs []uint, me uint, meal string, variant int) menu {
	today := s.Today()
	items := availableItems(db, room, eaterIDs, today)
	inv := toInventory(items, today)
	recs, lrecs := s.approvedRecipes(db)
	byID := map[uint]store.Recipe{}
	for _, r := range recs {
		byID[r.ID] = r
	}
	picked := logic.Pick(logic.Rank(lrecs, inv, meal), 3, variant)
	var k float64
	for _, p := range picked {
		k += p.Recipe.KcalPerServing
	}
	m := menu{Meal: meal, MenuKcal: int(k), Eaters: s.eaters(db, room, eaterIDs, me, meal, k)}
	for _, p := range picked {
		m.Dishes = append(m.Dishes, toDish(byID[p.Recipe.ID], p, items, today))
	}
	return m
}

func toDish(r store.Recipe, sc logic.Scored, items []store.FridgeItem, today string) dishOut {
	d := dishOut{ID: r.ID, Name: r.Name, Icon: r.Icon, ImageURL: r.ImageURL, Minutes: r.Minutes, CostPerServing: r.CostPerServing,
		KcalPerServing: r.KcalPerServing, Score: sc.Score, Complete: sc.Complete, MissingRequired: sc.MissingRequired, Reasons: logic.Reasons(sc)}
	for i, st := range sc.States {
		io := ingOut{CatalogID: st.CatalogID, Name: st.Name, Required: st.Required, Available: st.Available, Near: st.Near, Days: st.Days,
			Amount: st.Amount, Unit: st.Unit, Staple: logic.IsStaple(st.Name)}
		if i < len(r.Ingredients) {
			io.Icon = r.Ingredients[i].Catalog.Icon
		}
		for _, it := range items {
			if it.CatalogID != nil && *it.CatalogID == st.CatalogID {
				io.ExpiresOn = it.ExpiresOn
				break
			}
		}
		d.Ingredients = append(d.Ingredients, io)
	}
	return d
}

func suggestionKey(meal string, eaters []uint) string {
	parts := make([]string, len(eaters))
	for i, e := range eaters {
		parts[i] = strconv.Itoa(int(e))
	}
	return meal + "|" + strings.Join(parts, ",")
}

func (s *Server) usage(user uint) store.SuggestionUsage {
	u := store.SuggestionUsage{UserID: user, Date: s.Today()}
	s.DB.Where("user_id = ? AND date = ?", user, u.Date).First(&u)
	return u
}

func (s *Server) handleSuggestions(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Meal     string `json:"meal"`
		EaterIDs []uint `json:"eaterIds"`
		Refresh  bool   `json:"refresh"`
	}
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	me, room := userID(r), roomID(r)
	meal := validMeal(body.Meal)
	eaters := s.cleanEaters(room, body.EaterIDs, me)
	key := suggestionKey(meal, eaters)

	u := s.usage(me)
	// Mở lại kết quả đã có không tính lượt.
	if !(key == u.LastKey && !body.Refresh) {
		if u.Count >= freeSuggestionsPerDay {
			writeJSON(w, 429, map[string]any{"error": "Bạn đã dùng hết 3 lượt gợi ý miễn phí hôm nay", "remaining": 0, "limit": freeSuggestionsPerDay})
			return
		}
		if body.Refresh && key == u.LastKey {
			u.Variant++
		} else {
			u.Variant = 0
		}
		u.Count++
		u.LastKey = key
		s.DB.Save(&u)
	}
	m := s.buildMenu(s.DB, room, eaters, me, meal, u.Variant)
	writeJSON(w, 200, map[string]any{"menu": m, "remaining": freeSuggestionsPerDay - u.Count, "limit": freeSuggestionsPerDay})
}

// handleLastSuggestions trả lại kết quả gần nhất trong ngày (không tính lượt).
func (s *Server) handleLastSuggestions(w http.ResponseWriter, r *http.Request) {
	me, room := userID(r), roomID(r)
	u := s.usage(me)
	out := map[string]any{"remaining": freeSuggestionsPerDay - u.Count, "limit": freeSuggestionsPerDay, "menu": nil}
	if u.LastKey != "" {
		parts := strings.SplitN(u.LastKey, "|", 2)
		if len(parts) == 2 {
			eaters := s.cleanEaters(room, parseIDs(parts[1]), me)
			out["menu"] = s.buildMenu(s.DB, room, eaters, me, validMeal(parts[0]), u.Variant)
		}
	}
	writeJSON(w, 200, out)
}

type portionCtx struct {
	recipe   store.Recipe
	eaters   []eaterOut
	total    float64
	menuKcal float64
	meal     string
}

// portions: tính số suất từng người cho một món, dùng K của thực đơn.
func (s *Server) portions(db *gorm.DB, room, me uint, recipe store.Recipe, eaterIDs []uint, meal string, k float64) portionCtx {
	if k <= 0 {
		// Không có K từ client: dựng thực đơn mặc định, nếu món nằm trong đó dùng K của thực đơn.
		m := s.buildMenu(db, room, eaterIDs, me, meal, 0)
		k = float64(recipe.KcalPerServing)
		for _, d := range m.Dishes {
			if d.ID == recipe.ID {
				k = float64(m.MenuKcal)
			}
		}
	}
	pc := portionCtx{recipe: recipe, menuKcal: k, meal: meal}
	pc.eaters = s.eaters(db, room, eaterIDs, me, meal, k)
	for i := range pc.eaters {
		sv := logic.Servings(logic.MealEnergy(pc.eaters[i].energy, meal), k)
		pc.total += sv
		q := logic.RoundQuarter(sv)
		desc := logic.RiceDescription(sv)
		if recipe.PortionLabel != "" && recipe.PortionPerServing > 0 {
			n := math.Max(1, math.Round(q*recipe.PortionPerServing))
			desc += fmt.Sprintf(" · %s %s", logic.FormatNumber(n), recipe.PortionLabel)
		}
		pc.eaters[i].Portion = fmt.Sprintf("%s suất · %s", logic.FormatNumber(q), desc)
	}
	return pc
}

func (s *Server) handleRecipeDetail(w http.ResponseWriter, r *http.Request) {
	me := userID(r)
	room := parseID(r.URL.Query().Get("room"))
	if room == 0 || !s.isMember(room, me) {
		writeErr(w, 403, "Bạn không phải thành viên phòng này")
		return
	}
	var rec store.Recipe
	if err := s.DB.Preload("Ingredients.Catalog").Where("status = ?", "approved").First(&rec, parseID(chi.URLParam(r, "recipeID"))).Error; err != nil {
		writeErr(w, 404, "Không tìm thấy món")
		return
	}
	meal := validMeal(r.URL.Query().Get("meal"))
	eaterIDs := s.cleanEaters(room, parseIDs(r.URL.Query().Get("eaters")), me)
	k, _ := strconv.ParseFloat(r.URL.Query().Get("k"), 64)
	pc := s.portions(s.DB, room, me, rec, eaterIDs, meal, k)

	today := s.Today()
	items := availableItems(s.DB, room, eaterIDs, today)
	sc := logic.ScoreRecipe(toLogicRecipes([]store.Recipe{rec})[0], toInventory(items, today))
	dish := toDish(rec, sc, items, today)
	for i := range dish.Ingredients {
		ing := &dish.Ingredients[i]
		ing.AmountText = formatQty(logic.NeededAmount(ing.Amount, pc.total, ing.Unit), ing.Unit)
	}
	var steps []string
	for _, st := range strings.Split(rec.Steps, "\n") {
		if strings.TrimSpace(st) != "" {
			steps = append(steps, strings.TrimSpace(st))
		}
	}
	cost := int64(math.Round(float64(rec.CostPerServing)*pc.total/1000) * 1000)
	writeJSON(w, 200, map[string]any{
		"dish": dish, "steps": steps, "meal": meal, "eaters": pc.eaters, "menuKcal": int(pc.menuKcal),
		"totalServings": logic.Round(pc.total, 2), "totalCost": cost,
	})
}

func (s *Server) handleCook(w http.ResponseWriter, r *http.Request) {
	var body struct {
		RecipeID uint    `json:"recipeId"`
		EaterIDs []uint  `json:"eaterIds"`
		Meal     string  `json:"meal"`
		MenuKcal float64 `json:"menuKcal"`
	}
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	me, room := userID(r), roomID(r)
	var rec store.Recipe
	if err := s.DB.Preload("Ingredients.Catalog").Where("status = ?", "approved").First(&rec, body.RecipeID).Error; err != nil {
		writeErr(w, 404, "Không tìm thấy món")
		return
	}
	meal := validMeal(body.Meal)
	eaterIDs := s.cleanEaters(room, body.EaterIDs, me)
	today := s.Today()
	var deducted, added int
	err := s.DB.Transaction(func(tx *gorm.DB) error {
		pc := s.portions(tx, room, me, rec, eaterIDs, meal, body.MenuKcal)
		items := availableItems(tx, room, eaterIDs, today)
		for _, ing := range rec.Ingredients {
			if logic.IsStaple(ing.Catalog.Name) {
				continue
			}
			need := logic.NeededAmount(ing.Amount, pc.total, ing.Unit)
			used := false
			// Ưu tiên món hết hạn sớm hơn (items đã sắp theo expires_on).
			for i := range items {
				it := &items[i]
				if it.CatalogID == nil || *it.CatalogID != ing.CatalogID || it.Quantity <= 0 || need <= 0 {
					continue
				}
				take := math.Min(it.Quantity, need)
				it.Quantity = logic.Round(it.Quantity-take, 2)
				need -= take
				used = true
				upd := map[string]any{"quantity": it.Quantity}
				if it.Quantity <= 0 {
					upd["status"] = "used_up"
					upd["status_on"] = today
				}
				if err := tx.Model(&store.FridgeItem{}).Where("id = ?", it.ID).Updates(upd).Error; err != nil {
					return err
				}
			}
			if used {
				deducted++
				continue
			}
			// Thiếu: thêm vào danh sách đi chợ (không trùng món chưa mua).
			var n int64
			tx.Model(&store.ShoppingItem{}).Where("room_id = ? AND bought = ? AND lower(name) = lower(?)", room, false, ing.Catalog.Name).Count(&n)
			if n == 0 {
				si := store.ShoppingItem{RoomID: room, Name: ing.Catalog.Name, Quantity: formatQty(need, ing.Unit), Source: "Món: " + rec.Name,
					AddedBy: me, CreatedAt: s.Now()}
				if err := tx.Create(&si).Error; err != nil {
					return err
				}
			}
			added++
		}
		return nil
	})
	if err != nil {
		writeErr(w, 500, "Không nấu được món: "+err.Error())
		return
	}
	msg := fmt.Sprintf("Đã trừ %d nguyên liệu khỏi tủ", deducted)
	if added > 0 {
		msg += fmt.Sprintf(" · Thêm %d món vào danh sách đi chợ", added)
	}
	writeJSON(w, 200, map[string]any{"deducted": deducted, "added": added, "message": msg})
}
