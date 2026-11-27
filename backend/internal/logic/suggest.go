package logic

import (
	"fmt"
	"math"
	"sort"
	"strings"
)

// Gia vị cơ bản luôn coi là có sẵn, không tính điểm.
var Staples = map[string]bool{
	"muối": true, "đường": true, "nước mắm": true, "hạt nêm": true, "dầu ăn": true,
}

func IsStaple(name string) bool { return Staples[strings.ToLower(strings.TrimSpace(name))] }

type Ingredient struct {
	CatalogID uint
	Name      string
	Amount    float64
	Unit      string
	Required  bool
	IsMain    bool
}

type Recipe struct {
	ID             uint
	Name           string
	Meals          []string
	KcalPerServing float64
	Ingredients    []Ingredient
}

// Inventory: catalogID -> số ngày còn lại nhỏ nhất của món còn hạn (d >= 0).
type Inventory map[uint]int

type IngredientState struct {
	Ingredient
	Available bool `json:"available"`
	Days      int  `json:"days"`
	Near      bool `json:"near"`
}

type Scored struct {
	Recipe          Recipe
	Score           int
	MissingRequired int
	MissingOptional int
	Near            []IngredientState
	States          []IngredientState
	Complete        bool
}

func (s Scored) MainCatalog() uint {
	for _, ing := range s.Recipe.Ingredients {
		if ing.IsMain {
			return ing.CatalogID
		}
	}
	if len(s.Recipe.Ingredients) > 0 {
		return s.Recipe.Ingredients[0].CatalogID
	}
	return 0
}

// ScoreRecipe: 10 × nguyên liệu sắp hết hạn (d ≤ 2) + 3 × nguyên liệu khác có trong tủ
// − 2 × tùy chọn còn thiếu − 15 × bắt buộc còn thiếu.
func ScoreRecipe(r Recipe, inv Inventory) Scored {
	s := Scored{Recipe: r}
	for _, ing := range r.Ingredients {
		st := IngredientState{Ingredient: ing}
		if IsStaple(ing.Name) {
			st.Available = true
			st.Days = 9999
			s.States = append(s.States, st)
			continue
		}
		if d, ok := inv[ing.CatalogID]; ok {
			st.Available = true
			st.Days = d
			if d <= 2 {
				st.Near = true
				s.Score += 10
				s.Near = append(s.Near, st)
			} else {
				s.Score += 3
			}
		} else if ing.Required {
			s.MissingRequired++
			s.Score -= 15
		} else {
			s.MissingOptional++
			s.Score -= 2
		}
		s.States = append(s.States, st)
	}
	s.Complete = s.MissingRequired == 0
	return s
}

func hasMeal(r Recipe, meal string) bool {
	for _, m := range r.Meals {
		if m == meal {
			return true
		}
	}
	return false
}

// Rank trả về danh sách món đã chấm điểm theo thứ tự ưu tiên:
// món đủ nguyên liệu (điểm giảm dần), sau đó món thiếu ít nguyên liệu bắt buộc nhất.
func Rank(recipes []Recipe, inv Inventory, meal string) []Scored {
	var complete, incomplete []Scored
	for _, r := range recipes {
		if meal != "" && !hasMeal(r, meal) {
			continue
		}
		s := ScoreRecipe(r, inv)
		if s.Complete {
			complete = append(complete, s)
		} else {
			incomplete = append(incomplete, s)
		}
	}
	sort.SliceStable(complete, func(i, j int) bool {
		if complete[i].Score != complete[j].Score {
			return complete[i].Score > complete[j].Score
		}
		return complete[i].Recipe.ID < complete[j].Recipe.ID
	})
	sort.SliceStable(incomplete, func(i, j int) bool {
		a, b := incomplete[i], incomplete[j]
		if a.MissingRequired != b.MissingRequired {
			return a.MissingRequired < b.MissingRequired
		}
		if a.Score != b.Score {
			return a.Score > b.Score
		}
		return a.Recipe.ID < b.Recipe.ID
	})
	return append(complete, incomplete...)
}

// Pick chọn n món từ danh sách đã xếp hạng, ưu tiên không trùng nguyên liệu chính.
// variant > 0 dùng cho "Đổi gợi ý khác": xoay danh sách.
func Pick(ranked []Scored, n int, variant int) []Scored {
	if len(ranked) == 0 {
		return nil
	}
	ordered := ranked
	if variant > 0 && len(ranked) > n {
		off := (variant * n) % len(ranked)
		ordered = append(append([]Scored{}, ranked[off:]...), ranked[:off]...)
	}
	picked := []int{}
	usedMain := map[uint]bool{}
	for i, s := range ordered {
		if len(picked) >= n {
			break
		}
		m := s.MainCatalog()
		if usedMain[m] {
			continue
		}
		usedMain[m] = true
		picked = append(picked, i)
	}
	for i := range ordered {
		if len(picked) >= n {
			break
		}
		dup := false
		for _, p := range picked {
			if p == i {
				dup = true
			}
		}
		if !dup {
			picked = append(picked, i)
		}
	}
	sort.Ints(picked)
	out := make([]Scored, 0, len(picked))
	for _, i := range picked {
		out = append(out, ordered[i])
	}
	return out
}

type Reason struct {
	Text  string `json:"text"`
	Level string `json:"level"` // red | yellow | green | gray
}

func Reasons(s Scored) []Reason {
	var out []Reason
	if !s.Complete {
		out = append(out, Reason{fmt.Sprintf("Thiếu %d nguyên liệu", s.MissingRequired), "gray"})
	}
	tomorrow := false
	for _, st := range s.Near {
		out = append(out, Reason{"Dùng " + strings.ToLower(st.Name) + " sắp hết hạn", "red"})
		if st.Days <= 1 {
			tomorrow = true
		}
	}
	if tomorrow {
		out = append(out, Reason{"Hết hạn ngày mai", "red"})
	}
	if s.Complete && len(s.Near) == 0 {
		out = append(out, Reason{"Đủ nguyên liệu", "green"})
	}
	return out
}

// MealEnergy: eᵢ = Eᵢ × tỷ lệ bữa.
func MealEnergy(dailyTarget float64, meal string) float64 {
	r, ok := MealRatio[meal]
	if !ok {
		r = MealRatio["dinner"]
	}
	return dailyTarget * r
}

// Servings: sᵢ = eᵢ / K.
func Servings(mealEnergy, menuKcal float64) float64 {
	if menuKcal <= 0 {
		return 1
	}
	return mealEnergy / menuKcal
}

// RoundQuarter làm tròn tới 0,25 suất (tối thiểu 0,25).
func RoundQuarter(s float64) float64 {
	r := math.Round(s*4) / 4
	if r < 0.25 {
		r = 0.25
	}
	return r
}

// RiceDescription mô tả lượng cơm theo số suất.
func RiceDescription(s float64) string {
	q := RoundQuarter(s)
	switch {
	case q <= 0.75:
		return "1 bát cơm nhỏ"
	case q <= 1.25:
		return "1 bát cơm"
	case q <= 1.5:
		return "1,5 bát cơm"
	default:
		return fmt.Sprintf("%s bát cơm", FormatNumber(math.Round(q*2)/2))
	}
}

// FormatNumber hiển thị số kiểu Việt Nam (dấu phẩy thập phân), bỏ số 0 thừa.
func FormatNumber(v float64) string {
	s := fmt.Sprintf("%.2f", v)
	s = strings.TrimRight(strings.TrimRight(s, "0"), ".")
	return strings.ReplaceAll(s, ".", ",")
}

// NeededAmount: định lượng cần = định lượng 1 suất × tổng số suất, làm tròn hợp lý theo đơn vị.
func NeededAmount(perServing, totalServings float64, unit string) float64 {
	v := perServing * totalServings
	switch unit {
	case "g", "ml":
		return math.Ceil(v)
	default:
		return math.Ceil(v*2-1e-9) / 2
	}
}
