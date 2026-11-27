package api

import (
	"context"
	"fmt"
	"math/rand"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"tulanhchung/internal/store"
)

func (s *Server) issueToken(u store.User) (string, error) {
	claims := jwt.MapClaims{"sub": fmt.Sprint(u.ID), "exp": time.Now().Add(30 * 24 * time.Hour).Unix()}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(s.Cfg.JWTSecret))
}

func (s *Server) auth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := r.Header.Get("Authorization")
		raw := strings.TrimPrefix(h, "Bearer ")
		if raw == "" || raw == h {
			writeErr(w, 401, "Chưa đăng nhập")
			return
		}
		tok, err := jwt.Parse(raw, func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, fmt.Errorf("bad alg")
			}
			return []byte(s.Cfg.JWTSecret), nil
		})
		if err != nil || !tok.Valid {
			writeErr(w, 401, "Phiên đăng nhập hết hạn")
			return
		}
		sub, _ := tok.Claims.GetSubject()
		id := parseID(sub)
		var n int64
		s.DB.Model(&store.User{}).Where("id = ?", id).Count(&n)
		if n == 0 {
			writeErr(w, 401, "Tài khoản không tồn tại")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxUser, id)))
	})
}

func (s *Server) loginResponse(w http.ResponseWriter, u store.User) {
	tok, err := s.issueToken(u)
	if err != nil {
		writeErr(w, 500, "Không tạo được phiên đăng nhập")
		return
	}
	writeJSON(w, 200, map[string]any{"token": tok, "user": u})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct{ Email, Password string }
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	var u store.User
	if err := s.DB.Where("lower(email) = ?", strings.ToLower(strings.TrimSpace(body.Email))).First(&u).Error; err != nil ||
		bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(body.Password)) != nil {
		writeErr(w, 401, "Email hoặc mật khẩu không đúng")
		return
	}
	s.loginResponse(w, u)
}

var newUserColors = []string{"#2E9E6A", "#D9534F", "#3BA7B5", "#C76A2C", "#5C7AC7"}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var body struct{ Name, Email, Password string }
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	body.Email = strings.ToLower(strings.TrimSpace(body.Email))
	body.Name = strings.TrimSpace(body.Name)
	if body.Name == "" || !strings.Contains(body.Email, "@") || len(body.Password) < 6 {
		writeErr(w, 400, "Cần tên, email hợp lệ và mật khẩu từ 6 ký tự")
		return
	}
	var n int64
	s.DB.Model(&store.User{}).Where("lower(email) = ?", body.Email).Count(&n)
	if n > 0 {
		writeErr(w, 409, "Email đã được dùng")
		return
	}
	hash, _ := bcrypt.GenerateFromPassword([]byte(body.Password), bcrypt.DefaultCost)
	u := store.User{Name: body.Name, Email: body.Email, PasswordHash: string(hash), AvatarColor: newUserColors[rand.Intn(len(newUserColors))]}
	if err := s.DB.Create(&u).Error; err != nil {
		writeErr(w, 500, "Không tạo được tài khoản")
		return
	}
	s.loginResponse(w, u)
}

func (s *Server) handleDemoLogin(w http.ResponseWriter, r *http.Request) {
	if !s.Cfg.DemoMode {
		writeErr(w, 404, "Không tìm thấy")
		return
	}
	var u store.User
	if err := s.DB.First(&u, parseID(chi.URLParam(r, "userID"))).Error; err != nil {
		writeErr(w, 404, "Không tìm thấy tài khoản")
		return
	}
	s.loginResponse(w, u)
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	var u store.User
	s.DB.First(&u, userID(r))
	var rooms []store.Room
	s.DB.Table("rooms").Select("rooms.*").Joins("JOIN room_members ON room_members.room_id = rooms.id").
		Where("room_members.user_id = ?", u.ID).Order("rooms.id").Find(&rooms)
	var hp int64
	s.DB.Model(&store.HealthProfile{}).Where("user_id = ?", u.ID).Count(&hp)
	writeJSON(w, 200, map[string]any{"user": u, "rooms": rooms, "hasHealth": hp > 0})
}

func (s *Server) handleCreateRoom(w http.ResponseWriter, r *http.Request) {
	var body struct{ Name string }
	if err := readJSON(r, &body); err != nil || strings.TrimSpace(body.Name) == "" {
		writeErr(w, 400, "Hãy nhập tên phòng")
		return
	}
	var room store.Room
	for i := 0; i < 50; i++ {
		code := fmt.Sprintf("TLC-%03d", 100+rand.Intn(900))
		var n int64
		s.DB.Model(&store.Room{}).Where("invite_code = ?", code).Count(&n)
		if n == 0 {
			room = store.Room{Name: strings.TrimSpace(body.Name), InviteCode: code}
			break
		}
	}
	if room.InviteCode == "" {
		writeErr(w, 500, "Không sinh được mã mời")
		return
	}
	err := s.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&room).Error; err != nil {
			return err
		}
		return tx.Create(&store.RoomMember{RoomID: room.ID, UserID: userID(r), JoinedAt: time.Now()}).Error
	})
	if err != nil {
		writeErr(w, 500, "Không tạo được phòng")
		return
	}
	writeJSON(w, 201, room)
}

func (s *Server) handleJoinRoom(w http.ResponseWriter, r *http.Request) {
	var body struct{ Code string }
	_ = readJSON(r, &body)
	code := strings.ToUpper(strings.TrimSpace(body.Code))
	if code != "" && !strings.HasPrefix(code, "TLC-") {
		code = "TLC-" + code
	}
	var room store.Room
	if err := s.DB.Where("invite_code = ?", code).First(&room).Error; err != nil {
		writeErr(w, 404, "Không tìm thấy phòng")
		return
	}
	if !s.isMember(room.ID, userID(r)) {
		s.DB.Create(&store.RoomMember{RoomID: room.ID, UserID: userID(r), JoinedAt: time.Now()})
	}
	writeJSON(w, 200, room)
}
