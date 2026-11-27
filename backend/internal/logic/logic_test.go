package logic

import (
	"math"
	"testing"
)

func TestHealthLan(t *testing.T) {
	r := ComputeHealth(HealthInput{HeightCm: 158, WeightKg: 52, Age: 20, Sex: "female", ActivityLevel: 2, Goal: GoalLose})
	if Round(r.BMI, 1) != 20.8 || r.Category != "normal" {
		t.Fatalf("BMI = %v %s", r.BMI, r.Category)
	}
	if math.Round(r.BMR) != 1247 || math.Round(r.TDEE) != 1714 || math.Round(r.Target) != 1414 {
		t.Fatalf("BMR/TDEE/E = %v %v %v", r.BMR, r.TDEE, r.Target)
	}
	if e := math.Round(MealEnergy(r.Target, "dinner")); e != 382 {
		t.Fatalf("dinner = %v", e)
	}
}

func TestHealthTuan(t *testing.T) {
	in := HealthInput{HeightCm: 168, WeightKg: 48, Age: 18, Sex: "male", ActivityLevel: 2, Goal: GoalGain}
	r := ComputeHealth(in)
	if Round(r.BMI, 1) != 17.0 || r.Category != "underweight" {
		t.Fatalf("BMI = %v", r.BMI)
	}
	if math.Round(r.BMR) != 1445 || math.Round(r.TDEE) != 1987 || math.Round(r.Target) != 2287 {
		t.Fatalf("BMR/TDEE/E = %v %v %v", r.BMR, r.TDEE, r.Target)
	}
	if e := math.Round(MealEnergy(r.Target, "dinner")); e != 617 {
		t.Fatalf("dinner = %v", e)
	}
	in.Goal = GoalLose
	if Validate(in) != ErrLoseUnderweight {
		t.Fatal("underweight must not choose lose")
	}
}

func TestExpiry(t *testing.T) {
	cases := map[int]string{-1: "expired", 0: "red", 1: "red", 2: "yellow", 3: "yellow", 4: "green"}
	for d, lvl := range cases {
		if Expiry(d).Level != lvl {
			t.Errorf("d=%d: %s", d, Expiry(d).Level)
		}
	}
	if DaysUntil("2026-11-27", "2026-11-28") != 1 {
		t.Error("DaysUntil")
	}
}

func TestMinTransfers(t *testing.T) {
	// Minh=1, Lan=2, Tuấn=3, Hà=4
	b := map[uint]int64{1: 750000, 2: -50000, 3: -250000, 4: -450000}
	tr := MinTransfers(b)
	want := []Transfer{{4, 1, 450000}, {3, 1, 250000}, {2, 1, 50000}}
	if len(tr) != len(want) {
		t.Fatalf("got %v", tr)
	}
	for i := range want {
		if tr[i] != want[i] {
			t.Fatalf("got %v", tr)
		}
	}
}

func TestEqualShares(t *testing.T) {
	s := EqualShares(100000, []uint{1, 2, 3}, 1)
	if s[2] != 33000 || s[3] != 33000 || s[1] != 34000 {
		t.Fatalf("%v", s)
	}
	s = EqualShares(300000, []uint{1, 2, 3, 4}, 1)
	for _, v := range s {
		if v != 75000 {
			t.Fatalf("%v", s)
		}
	}
}

// Kiểm tra 3 món bữa tối của Lan + Tuấn sau khi lưu hóa đơn mẫu.
func TestSuggestDinner(t *testing.T) {
	const (
		rauMuong uint = iota + 1
		toi
		dauPhu
		caChua
		hanhLa
		trung
		thitBaChi
		hanhTim
		miGoi
		rauCai
		caRoPhi
		sa
		dua
		bapCai
		thitBam
	)
	inv := Inventory{rauMuong: 1, toi: 30, dauPhu: 2, caChua: 7, trung: 14, thitBaChi: 3, miGoi: 90, caRoPhi: 20, bapCai: 5}
	ing := func(id uint, name string, req, main bool) Ingredient {
		return Ingredient{CatalogID: id, Name: name, Amount: 1, Required: req, IsMain: main}
	}
	ld := []string{"lunch", "dinner"}
	recipes := []Recipe{
		{1, "Rau muống xào tỏi", ld, 120, []Ingredient{ing(rauMuong, "Rau muống", true, true), ing(toi, "Tỏi", true, false)}},
		{2, "Đậu phụ sốt cà chua", ld, 310, []Ingredient{ing(dauPhu, "Đậu phụ", true, true), ing(caChua, "Cà chua", true, false), ing(hanhLa, "Hành lá", false, false)}},
		{3, "Canh trứng cà chua", ld, 160, []Ingredient{ing(trung, "Trứng", true, true), ing(caChua, "Cà chua", true, false)}},
		{4, "Thịt kho trứng", ld, 520, []Ingredient{ing(thitBaChi, "Thịt ba chỉ", true, true), ing(trung, "Trứng", true, false), ing(hanhTim, "Hành tím", true, false)}},
		{5, "Mì xào rau cải", ld, 450, []Ingredient{ing(miGoi, "Mì gói", true, true), ing(rauCai, "Rau cải", true, false), ing(trung, "Trứng", true, false)}},
		{6, "Cá rô phi chiên", ld, 350, []Ingredient{ing(caRoPhi, "Cá rô phi", true, true), ing(sa, "Sả", true, false)}},
		{7, "Canh chua cá", ld, 230, []Ingredient{ing(caRoPhi, "Cá rô phi", true, true), ing(dua, "Dứa", true, false), ing(caChua, "Cà chua", true, false)}},
		{8, "Canh bắp cải thịt băm", ld, 150, []Ingredient{ing(bapCai, "Bắp cải", true, true), ing(thitBam, "Thịt băm", true, false)}},
		{9, "Mì trứng", []string{"breakfast"}, 420, []Ingredient{ing(miGoi, "Mì gói", true, true), ing(trung, "Trứng", true, false)}},
	}
	got := Pick(Rank(recipes, inv, "dinner"), 3, 0)
	wantNames := []string{"Rau muống xào tỏi", "Đậu phụ sốt cà chua", "Canh trứng cà chua"}
	wantScores := []int{13, 11, 6}
	if len(got) != 3 {
		t.Fatalf("got %d", len(got))
	}
	var k float64
	for i, s := range got {
		if s.Recipe.Name != wantNames[i] || s.Score != wantScores[i] {
			t.Fatalf("#%d: %s (%d)", i, s.Recipe.Name, s.Score)
		}
		k += s.Recipe.KcalPerServing
	}
	if k != 590 {
		t.Fatalf("K = %v", k)
	}
	lan := Servings(MealEnergy(1413.9375, "dinner"), k)
	tuan := Servings(MealEnergy(2286.875, "dinner"), k)
	if Round(lan, 2) != 0.65 || Round(tuan, 2) != 1.05 {
		t.Fatalf("servings %v %v", lan, tuan)
	}
	if NeededAmount(1, lan+tuan, "bìa") != 2 {
		t.Fatal("needed tofu")
	}
}
