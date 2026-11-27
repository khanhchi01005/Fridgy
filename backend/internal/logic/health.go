// Package logic chứa toàn bộ công thức tính toán cố định (không dùng AI),
// để kết quả luôn giống nhau giữa các lần demo.
package logic

import (
	"errors"
	"math"
)

// Hệ số vận động 5 mức.
var ActivityFactors = []float64{1.2, 1.375, 1.55, 1.725, 1.9}

var ActivityLabels = []string{"Ít vận động", "Vận động nhẹ", "Vận động vừa", "Vận động nhiều", "Vận động rất nhiều"}

const (
	GoalMaintain = "maintain"
	GoalGain     = "gain"
	GoalLose     = "lose"

	DefaultEnergy = 2000.0
)

// Tỷ lệ năng lượng theo bữa.
var MealRatio = map[string]float64{
	"breakfast": 0.25,
	"lunch":     0.38,
	"dinner":    0.27,
	"snack":     0.10,
}

type HealthInput struct {
	HeightCm      float64
	WeightKg      float64
	Age           int
	Sex           string // "male" | "female"
	ActivityLevel int    // 1..5
	Goal          string
}

type HealthResult struct {
	BMI      float64 `json:"bmi"`
	Category string  `json:"category"`
	BMR      float64 `json:"bmr"`
	TDEE     float64 `json:"tdee"`
	Target   float64 `json:"target"`
}

var ErrLoseUnderweight = errors.New("BMI dưới 18,5 không được chọn giảm cân")

func BMI(weightKg, heightCm float64) float64 {
	h := heightCm / 100
	if h <= 0 {
		return 0
	}
	return weightKg / (h * h)
}

func BMICategory(bmi float64) string {
	switch {
	case bmi < 18.5:
		return "underweight"
	case bmi < 25:
		return "normal"
	case bmi < 30:
		return "overweight"
	default:
		return "obese"
	}
}

func BMR(in HealthInput) float64 {
	s := -161.0
	if in.Sex == "male" {
		s = 5
	}
	return 10*in.WeightKg + 6.25*in.HeightCm - 5*float64(in.Age) + s
}

func Validate(in HealthInput) error {
	if in.HeightCm < 80 || in.HeightCm > 250 {
		return errors.New("Chiều cao phải trong khoảng 80–250 cm")
	}
	if in.WeightKg < 20 || in.WeightKg > 300 {
		return errors.New("Cân nặng phải trong khoảng 20–300 kg")
	}
	if in.Age < 10 || in.Age > 100 {
		return errors.New("Tuổi phải trong khoảng 10–100")
	}
	if in.Sex != "male" && in.Sex != "female" {
		return errors.New("Giới tính không hợp lệ")
	}
	if in.ActivityLevel < 1 || in.ActivityLevel > 5 {
		return errors.New("Mức vận động không hợp lệ")
	}
	if in.Goal != GoalMaintain && in.Goal != GoalGain && in.Goal != GoalLose {
		return errors.New("Mục tiêu không hợp lệ")
	}
	if in.Goal == GoalLose && BMI(in.WeightKg, in.HeightCm) < 18.5 {
		return ErrLoseUnderweight
	}
	return nil
}

// ComputeHealth tính BMI, BMR, TDEE và năng lượng mục tiêu E (giá trị chưa làm tròn).
func ComputeHealth(in HealthInput) HealthResult {
	bmi := BMI(in.WeightKg, in.HeightCm)
	bmr := BMR(in)
	lvl := in.ActivityLevel
	if lvl < 1 || lvl > 5 {
		lvl = 2
	}
	tdee := bmr * ActivityFactors[lvl-1]
	target := tdee
	switch in.Goal {
	case GoalGain:
		target = tdee + 300
	case GoalLose:
		if bmi >= 18.5 {
			target = math.Max(tdee-300, bmr)
		}
	}
	return HealthResult{BMI: bmi, Category: BMICategory(bmi), BMR: bmr, TDEE: tdee, Target: target}
}

// Round làm tròn tới số chữ số thập phân cho trước.
func Round(v float64, digits int) float64 {
	p := math.Pow(10, float64(digits))
	return math.Round(v*p) / p
}
