package api

import (
	"math"
	"net/http"
	"time"

	"tulanhchung/internal/logic"
	"tulanhchung/internal/store"
)

// Dữ liệu sức khỏe chỉ đọc/ghi qua /me/health, luôn theo người đang đăng nhập.

type healthOut struct {
	Profile  *store.HealthProfile `json:"profile"`
	Computed *healthComputed      `json:"computed"`
}

type healthComputed struct {
	BMI      float64 `json:"bmi"`
	Category string  `json:"category"`
	BMR      int     `json:"bmr"`
	TDEE     int     `json:"tdee"`
	Target   int     `json:"target"`
}

func computed(hp store.HealthProfile) *healthComputed {
	r := logic.ComputeHealth(healthInput(hp))
	return &healthComputed{BMI: logic.Round(r.BMI, 1), Category: r.Category, BMR: int(math.Round(r.BMR)), TDEE: int(math.Round(r.TDEE)), Target: int(math.Round(r.Target))}
}

func (s *Server) handleGetHealth(w http.ResponseWriter, r *http.Request) {
	var hp store.HealthProfile
	if err := s.DB.Where("user_id = ?", userID(r)).First(&hp).Error; err != nil {
		writeJSON(w, 200, healthOut{})
		return
	}
	writeJSON(w, 200, healthOut{Profile: &hp, Computed: computed(hp)})
}

func (s *Server) handlePutHealth(w http.ResponseWriter, r *http.Request) {
	var hp store.HealthProfile
	if err := readJSON(r, &hp); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	if err := logic.Validate(healthInput(hp)); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	hp.UserID = userID(r)
	hp.UpdatedAt = time.Now()
	if err := s.DB.Save(&hp).Error; err != nil {
		writeErr(w, 500, "Không lưu được hồ sơ")
		return
	}
	writeJSON(w, 200, healthOut{Profile: &hp, Computed: computed(hp)})
}

func (s *Server) handleDeleteHealth(w http.ResponseWriter, r *http.Request) {
	s.DB.Where("user_id = ?", userID(r)).Delete(&store.HealthProfile{})
	writeJSON(w, 200, healthOut{})
}
