package api

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"tulanhchung/internal/store"
)

func (s *Server) handleAdminRecipes(w http.ResponseWriter, r *http.Request) {
	var recs []store.Recipe
	s.DB.Preload("Ingredients.Catalog").Order("id").Find(&recs)
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	out := []store.Recipe{}
	for _, rc := range recs {
		if q == "" || strings.Contains(strings.ToLower(rc.Name), q) {
			out = append(out, rc)
		}
	}
	writeJSON(w, 200, out)
}

type recipeInput struct {
	Name           string   `json:"name"`
	Icon           string   `json:"icon"`
	ImageURL       string   `json:"imageUrl"`
	Minutes        int      `json:"minutes"`
	CostPerServing int64    `json:"costPerServing"`
	KcalPerServing int      `json:"kcalPerServing"`
	Meals          []string `json:"meals"`
	Steps          []string `json:"steps"`
	Status         string   `json:"status"`
	Source         string   `json:"source"`
	PortionLabel   string   `json:"portionLabel"`
	PortionPer     float64  `json:"portionPerServing"`
	Ingredients    []struct {
		Name     string  `json:"name"`
		Amount   float64 `json:"amount"`
		Unit     string  `json:"unit"`
		Required bool    `json:"required"`
		IsMain   bool    `json:"isMain"`
	} `json:"ingredients"`
}

func (in recipeInput) validate() string {
	if strings.TrimSpace(in.Name) == "" {
		return "Cần tên món"
	}
	switch in.Status {
	case "approved", "pending", "needs_fix":
	default:
		return "Trạng thái không hợp lệ"
	}
	if len(in.Ingredients) == 0 {
		return "Cần ít nhất một nguyên liệu"
	}
	if in.KcalPerServing < 0 || in.CostPerServing < 0 || in.Minutes < 0 {
		return "Số liệu không được âm"
	}
	return ""
}

func saveRecipe(tx *gorm.DB, rec *store.Recipe, in recipeInput) error {
	rec.Name = strings.TrimSpace(in.Name)
	rec.Icon = in.Icon
	if rec.Icon == "" {
		rec.Icon = "🍽️"
	}
	rec.ImageURL, rec.Minutes, rec.CostPerServing, rec.KcalPerServing = in.ImageURL, in.Minutes, in.CostPerServing, in.KcalPerServing
	var meals []string
	for _, m := range in.Meals {
		if m == "breakfast" || m == "lunch" || m == "dinner" {
			meals = append(meals, m)
		}
	}
	if len(meals) == 0 {
		meals = []string{"lunch", "dinner"}
	}
	rec.Meals = strings.Join(meals, ",")
	var steps []string
	for _, st := range in.Steps {
		if strings.TrimSpace(st) != "" {
			steps = append(steps, strings.TrimSpace(st))
		}
	}
	rec.Steps = strings.Join(steps, "\n")
	rec.Status = in.Status
	rec.Source = in.Source
	if rec.Source == "" {
		rec.Source = "Quản trị viên"
	}
	rec.PortionLabel, rec.PortionPerServing = in.PortionLabel, in.PortionPer
	rec.Ingredients = nil
	if err := tx.Save(rec).Error; err != nil {
		return err
	}
	if err := tx.Where("recipe_id = ?", rec.ID).Delete(&store.RecipeIngredient{}).Error; err != nil {
		return err
	}
	hasMain := false
	for i, ing := range in.Ingredients {
		name := strings.TrimSpace(ing.Name)
		if name == "" {
			continue
		}
		c := resolveCatalog(tx, nil, name)
		if c == nil || !strings.EqualFold(c.Name, name) {
			// Nguyên liệu mới: thêm vào danh mục thực phẩm.
			var exact store.FoodCatalog
			if tx.Where("lower(name) = lower(?)", name).First(&exact).Error != nil {
				exact = store.FoodCatalog{Name: name, DefaultDays: 7, Compartment: "fridge", Unit: ing.Unit, Icon: "🛒"}
				if err := tx.Create(&exact).Error; err != nil {
					return err
				}
			}
			c = &exact
		}
		unit := ing.Unit
		if unit == "" {
			unit = c.Unit
		}
		main := ing.IsMain && !hasMain
		if main {
			hasMain = true
		}
		if !hasMain && i == len(in.Ingredients)-1 {
			main = true
		}
		if err := tx.Create(&store.RecipeIngredient{RecipeID: rec.ID, CatalogID: c.ID, Amount: ing.Amount, Unit: unit, Required: ing.Required, IsMain: main}).Error; err != nil {
			return err
		}
	}
	return nil
}

func (s *Server) handleAdminCreateRecipe(w http.ResponseWriter, r *http.Request) {
	var in recipeInput
	if err := readJSON(r, &in); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	if msg := in.validate(); msg != "" {
		writeErr(w, 400, msg)
		return
	}
	var rec store.Recipe
	if err := s.DB.Transaction(func(tx *gorm.DB) error { return saveRecipe(tx, &rec, in) }); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	s.DB.Preload("Ingredients.Catalog").First(&rec, rec.ID)
	writeJSON(w, 201, rec)
}

func (s *Server) handleAdminUpdateRecipe(w http.ResponseWriter, r *http.Request) {
	var rec store.Recipe
	if err := s.DB.First(&rec, parseID(chi.URLParam(r, "recipeID"))).Error; err != nil {
		writeErr(w, 404, "Không tìm thấy món")
		return
	}
	var in recipeInput
	if err := readJSON(r, &in); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	if msg := in.validate(); msg != "" {
		writeErr(w, 400, msg)
		return
	}
	if err := s.DB.Transaction(func(tx *gorm.DB) error { return saveRecipe(tx, &rec, in) }); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	s.DB.Preload("Ingredients.Catalog").First(&rec, rec.ID)
	writeJSON(w, 200, rec)
}
