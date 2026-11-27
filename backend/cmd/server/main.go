package main

import (
	"flag"
	"log"
	"net/http"
	"os"
	"strings"

	"tulanhchung/internal/api"
	"tulanhchung/internal/store"
)

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func main() {
	reset := flag.Bool("reset", false, "xóa và seed lại dữ liệu mẫu theo ngày demo rồi thoát")
	flag.Parse()

	cfg := api.Config{
		DemoMode:     strings.EqualFold(env("DEMO_MODE", "true"), "true"),
		DemoDate:     os.Getenv("DEMO_DATE"),
		JWTSecret:    env("JWT_SECRET", "dev-secret-change-me"),
		VisionAPIKey: os.Getenv("VISION_API_KEY"),
		UploadDir:    env("UPLOAD_DIR", "uploads"),
		StaticDir:    env("STATIC_DIR", "../web/dist"),
		CORSOrigin:   os.Getenv("CORS_ORIGIN"),
	}
	db, err := store.Open(env("DATABASE_URL", "tulanhchung.db"))
	if err != nil {
		log.Fatalf("không mở được CSDL: %v", err)
	}
	srv := &api.Server{DB: db, Cfg: cfg}

	var users int64
	db.Model(&store.User{}).Count(&users)
	if *reset || users == 0 || strings.EqualFold(os.Getenv("RESET_ON_START"), "true") {
		if err := store.Reset(db, srv.Today()); err != nil {
			log.Fatalf("seed lỗi: %v", err)
		}
		log.Printf("Đã seed dữ liệu mẫu với ngày demo D = %s", srv.Today())
		if *reset {
			return
		}
	}

	addr := ":" + env("PORT", "8080")
	log.Printf("Fridgy API chạy ở %s (DEMO_MODE=%v, ngày demo %s)", addr, cfg.DemoMode, srv.Today())
	log.Fatal(http.ListenAndServe(addr, srv.Router()))
}
