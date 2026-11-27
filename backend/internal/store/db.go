package store

import (
	"log"
	"os"
	"strings"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Open mở PostgreSQL nếu url bắt đầu bằng postgres://, ngược lại dùng file SQLite (tiện chạy máy).
func Open(url string) (*gorm.DB, error) {
	cfg := &gorm.Config{Logger: logger.New(log.New(os.Stderr, "", log.LstdFlags), logger.Config{
		SlowThreshold: time.Second, LogLevel: logger.Warn, IgnoreRecordNotFoundError: true,
	})}
	var dial gorm.Dialector
	if strings.HasPrefix(url, "postgres://") || strings.HasPrefix(url, "postgresql://") {
		dial = postgres.Open(url)
	} else {
		if url == "" {
			url = "tulanhchung.db"
		}
		dial = sqlite.Open(url + "?_pragma=busy_timeout(10000)&_pragma=journal_mode(WAL)")
	}
	db, err := gorm.Open(dial, cfg)
	if err != nil {
		return nil, err
	}
	return db, db.AutoMigrate(AllModels()...)
}
