package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"gorm.io/gorm"

	"tulanhchung/internal/logic"
	"tulanhchung/internal/store"
)

type Config struct {
	DemoMode     bool
	DemoDate     string // YYYY-MM-DD, rỗng = ngày thật
	JWTSecret    string
	VisionAPIKey string
	UploadDir    string
	StaticDir    string
	CORSOrigin   string
}

type Server struct {
	DB  *gorm.DB
	Cfg Config

	mu           sync.RWMutex
	dateOverride string
}

var vnZone = func() *time.Location {
	if loc, err := time.LoadLocation("Asia/Ho_Chi_Minh"); err == nil {
		return loc
	}
	return time.FixedZone("ICT", 7*3600)
}()

// Today trả về "ngày demo": công tắc trong chế độ demo > biến DEMO_DATE > ngày thật.
func (s *Server) Today() string {
	s.mu.RLock()
	o := s.dateOverride
	s.mu.RUnlock()
	if o != "" {
		return o
	}
	if s.Cfg.DemoDate != "" {
		return s.Cfg.DemoDate
	}
	return time.Now().In(vnZone).Format(logic.DateLayout)
}

// Now: thời điểm theo ngày demo + giờ thật (để sắp xếp khoản chi mới nhất).
func (s *Server) Now() time.Time {
	now := time.Now().In(vnZone)
	d, err := time.ParseInLocation(logic.DateLayout, s.Today(), vnZone)
	if err != nil {
		return now
	}
	return time.Date(d.Year(), d.Month(), d.Day(), now.Hour(), now.Minute(), now.Second(), now.Nanosecond(), vnZone).UTC()
}

func (s *Server) Router() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.Recoverer)
	r.Use(s.cors)

	r.Route("/api", func(r chi.Router) {
		r.Get("/config", s.handleConfig)
		r.Post("/auth/login", s.handleLogin)
		r.Post("/auth/register", s.handleRegister)
		r.Post("/auth/demo/{userID}", s.handleDemoLogin)
		r.Get("/uploads/*", s.handleUpload)

		r.Group(func(r chi.Router) {
			r.Use(s.auth)
			r.Get("/me", s.handleMe)
			r.Get("/me/health", s.handleGetHealth)
			r.Put("/me/health", s.handlePutHealth)
			r.Delete("/me/health", s.handleDeleteHealth)
			r.Post("/rooms", s.handleCreateRoom)
			r.Post("/rooms/join", s.handleJoinRoom)
			r.Get("/catalog", s.handleCatalog)
			r.Patch("/items/{itemID}", s.handlePatchItem)
			r.Get("/recipes/{recipeID}", s.handleRecipeDetail)

			r.Post("/demo/reset", s.handleDemoReset)
			r.Post("/demo/date", s.handleDemoDate)

			r.Route("/rooms/{roomID}", func(r chi.Router) {
				r.Use(s.roomMember)
				r.Get("/home", s.handleHome)
				r.Get("/items", s.handleListItems)
				r.Post("/items", s.handleAddItem)
				r.Post("/receipts", s.handleReceipt)
				r.Post("/receipts/confirm", s.handleReceiptConfirm)
				r.Get("/alerts", s.handleAlerts)
				r.Post("/suggestions", s.handleSuggestions)
				r.Get("/suggestions/last", s.handleLastSuggestions)
				r.Post("/cook", s.handleCook)
				r.Get("/expenses", s.handleListExpenses)
				r.Post("/expenses", s.handleAddExpense)
				r.Get("/balances", s.handleBalances)
				r.Post("/settlements", s.handleSettle)
				r.Get("/shopping", s.handleShopping)
				r.Post("/shopping", s.handleAddShopping)
				r.Patch("/shopping/{shopID}", s.handlePatchShopping)
				r.Post("/orders", s.handleOrder)
			})

			r.Route("/admin", func(r chi.Router) {
				r.Use(s.adminOnly)
				r.Get("/recipes", s.handleAdminRecipes)
				r.Post("/recipes", s.handleAdminCreateRecipe)
				r.Put("/recipes/{recipeID}", s.handleAdminUpdateRecipe)
			})
		})
	})

	// Phục vụ frontend đã build (SPA) nếu có.
	if s.Cfg.StaticDir != "" {
		if _, err := os.Stat(filepath.Join(s.Cfg.StaticDir, "index.html")); err == nil {
			fs := http.FileServer(http.Dir(s.Cfg.StaticDir))
			r.Get("/*", func(w http.ResponseWriter, req *http.Request) {
				p := filepath.Join(s.Cfg.StaticDir, filepath.Clean("/"+req.URL.Path))
				if st, err := os.Stat(p); err == nil && !st.IsDir() {
					fs.ServeHTTP(w, req)
					return
				}
				http.ServeFile(w, req, filepath.Join(s.Cfg.StaticDir, "index.html"))
			})
		}
	}
	return r
}

func (s *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := s.Cfg.CORSOrigin
		if origin == "" {
			origin = "*"
		}
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ---------- tiện ích ----------

type ctxKey int

const (
	ctxUser ctxKey = iota
	ctxRoom
)

func userID(r *http.Request) uint { return r.Context().Value(ctxUser).(uint) }
func roomID(r *http.Request) uint { return r.Context().Value(ctxRoom).(uint) }

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func readJSON(r *http.Request, v any) error {
	defer r.Body.Close()
	return json.NewDecoder(r.Body).Decode(v)
}

func parseID(s string) uint {
	n, _ := strconv.ParseUint(s, 10, 64)
	return uint(n)
}

func parseIDs(s string) []uint {
	var out []uint
	for _, p := range strings.Split(s, ",") {
		if id := parseID(strings.TrimSpace(p)); id > 0 {
			out = append(out, id)
		}
	}
	return out
}

func (s *Server) isMember(room, user uint) bool {
	var n int64
	s.DB.Model(&store.RoomMember{}).Where("room_id = ? AND user_id = ?", room, user).Count(&n)
	return n > 0
}

func (s *Server) roomMember(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := parseID(chi.URLParam(r, "roomID"))
		if id == 0 || !s.isMember(id, userID(r)) {
			writeErr(w, http.StatusForbidden, "Bạn không phải thành viên phòng này")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxRoom, id)))
	})
}

func (s *Server) adminOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var u store.User
		if err := s.DB.First(&u, userID(r)).Error; err != nil || !u.IsAdmin {
			writeErr(w, http.StatusForbidden, "Chỉ tài khoản quản trị được truy cập")
			return
		}
		next.ServeHTTP(w, r)
	})
}

type memberOut struct {
	ID    uint   `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

func (s *Server) members(room uint) []store.User {
	var users []store.User
	s.DB.Table("users").Select("users.*").
		Joins("JOIN room_members ON room_members.user_id = users.id").
		Where("room_members.room_id = ?", room).
		Order("room_members.joined_at, users.id").Find(&users)
	return users
}

func memberList(users []store.User) []memberOut {
	out := make([]memberOut, 0, len(users))
	for _, u := range users {
		out = append(out, memberOut{u.ID, u.Name, u.AvatarColor})
	}
	return out
}

func memberIDs(users []store.User) []uint {
	ids := make([]uint, 0, len(users))
	for _, u := range users {
		ids = append(ids, u.ID)
	}
	return ids
}

func (s *Server) handleConfig(w http.ResponseWriter, r *http.Request) {
	out := map[string]any{"demoMode": s.Cfg.DemoMode, "today": s.Today()}
	if s.Cfg.DemoMode {
		var users []store.User
		s.DB.Where("email IN ?", []string{"minh@demo.vn", "lan@demo.vn", "tuan@demo.vn", "ha@demo.vn", "admin@demo.vn"}).Order("id").Find(&users)
		out["demoUsers"] = users
	}
	writeJSON(w, 200, out)
}

func (s *Server) handleDemoReset(w http.ResponseWriter, r *http.Request) {
	if !s.Cfg.DemoMode {
		writeErr(w, 404, "Không tìm thấy")
		return
	}
	s.mu.Lock()
	s.dateOverride = ""
	s.mu.Unlock()
	if err := store.Reset(s.DB, s.Today()); err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "today": s.Today()})
}

func (s *Server) handleDemoDate(w http.ResponseWriter, r *http.Request) {
	if !s.Cfg.DemoMode {
		writeErr(w, 404, "Không tìm thấy")
		return
	}
	var body struct {
		Date   string `json:"date"`
		Offset int    `json:"offset"`
	}
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	next := body.Date
	if next == "" && body.Offset != 0 {
		next = logic.AddDays(s.Today(), body.Offset)
	}
	if next != "" {
		if _, err := time.Parse(logic.DateLayout, next); err != nil {
			writeErr(w, 400, "Ngày không hợp lệ")
			return
		}
	}
	s.mu.Lock()
	s.dateOverride = next
	s.mu.Unlock()
	writeJSON(w, 200, map[string]any{"today": s.Today()})
}

func (s *Server) handleUpload(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(chi.URLParam(r, "*"))
	if name == "." || name == "/" || strings.Contains(name, "..") {
		writeErr(w, 404, "Không tìm thấy")
		return
	}
	http.ServeFile(w, r, filepath.Join(s.Cfg.UploadDir, name))
}

var errNotFound = errors.New("not found")
