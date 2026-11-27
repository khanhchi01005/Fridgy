package logic

import (
	"fmt"
	"time"
)

const DateLayout = "2006-01-02"

// DaysUntil trả về số ngày từ today đến expires (cả hai dạng YYYY-MM-DD).
func DaysUntil(today, expires string) int {
	t, err1 := time.Parse(DateLayout, today)
	e, err2 := time.Parse(DateLayout, expires)
	if err1 != nil || err2 != nil {
		return 9999
	}
	return int(e.Sub(t).Hours() / 24)
}

// AddDays cộng n ngày vào ngày dạng YYYY-MM-DD.
func AddDays(day string, n int) string {
	t, err := time.Parse(DateLayout, day)
	if err != nil {
		return day
	}
	return t.AddDate(0, 0, n).Format(DateLayout)
}

type ExpiryStatus struct {
	Days  int    `json:"days"`
	Level string `json:"level"` // expired | red | yellow | green
	Label string `json:"label"`
}

func Expiry(d int) ExpiryStatus {
	switch {
	case d < 0:
		return ExpiryStatus{d, "expired", "Đã hết hạn"}
	case d == 0:
		return ExpiryStatus{d, "red", "Hết hạn hôm nay"}
	case d == 1:
		return ExpiryStatus{d, "red", "Hết hạn ngày mai"}
	case d <= 3:
		return ExpiryStatus{d, "yellow", fmt.Sprintf("Còn %d ngày", d)}
	default:
		return ExpiryStatus{d, "green", fmt.Sprintf("Còn %d ngày", d)}
	}
}

// IsExpiringSoon: thẻ "Sắp hết hạn" đếm các món có d <= 3 (kể cả đã hết hạn chưa xử lý).
func IsExpiringSoon(d int) bool { return d <= 3 }
