package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"tulanhchung/internal/store"
)

type client struct {
	t     *testing.T
	h     http.Handler
	token string
}

func (c *client) do(method, path string, body any, out any) int {
	c.t.Helper()
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if c.token != "" {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}
	rec := httptest.NewRecorder()
	c.h.ServeHTTP(rec, req)
	if out != nil {
		_ = json.Unmarshal(rec.Body.Bytes(), out)
	}
	return rec.Code
}

func (c *client) login(email string) {
	var res struct{ Token string }
	c.token = ""
	if code := c.do("POST", "/api/auth/login", map[string]string{"email": email, "password": "demo123"}, &res); code != 200 {
		c.t.Fatalf("login %s: %d", email, code)
	}
	c.token = res.Token
}

// Chạy trọn kịch bản demo và đối chiếu với tiêu chí hoàn thành.
func TestDemoScenario(t *testing.T) {
	dir := t.TempDir()
	db, err := store.Open(filepath.Join(dir, "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	srv := &Server{DB: db, Cfg: Config{DemoMode: true, DemoDate: "2026-11-27", JWTSecret: "x", UploadDir: dir}}
	if err := store.Reset(db, srv.Today()); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if sqlDB, err := db.DB(); err == nil {
			sqlDB.Close()
		}
	})
	c := &client{t: t, h: srv.Router()}

	// 1. Đăng nhập Minh, Trang chủ phòng 302.
	c.login("minh@demo.vn")
	var me struct {
		User  store.User
		Rooms []store.Room
	}
	c.do("GET", "/api/me", nil, &me)
	if len(me.Rooms) != 1 || me.Rooms[0].InviteCode != "TLC-302" {
		t.Fatalf("rooms %+v", me.Rooms)
	}
	room := me.Rooms[0].ID
	rp := func(p string) string { return fmt.Sprintf("/api/rooms/%d%s", room, p) }
	var home struct {
		Members       []memberOut
		ExpiringCount int
		ItemCount     int
	}
	c.do("GET", rp("/home"), nil, &home)
	if len(home.Members) != 4 || home.ExpiringCount != 3 || home.ItemCount != 8 {
		t.Fatalf("home %+v", home)
	}

	// 2. Hóa đơn: 8 món, 320.000đ; sữa chua là đồ riêng Minh.
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	fw, _ := mw.CreateFormFile("file", "hoadon.png")
	fw.Write([]byte("\x89PNG\r\n\x1a\nfake"))
	mw.Close()
	req := httptest.NewRequest("POST", rp("/receipts"), &body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+c.token)
	rec := httptest.NewRecorder()
	c.h.ServeHTTP(rec, req)
	var rc struct {
		ReceiptURL string
		Items      []map[string]any
		Total      int64
	}
	json.Unmarshal(rec.Body.Bytes(), &rc)
	if len(rc.Items) != 8 || rc.Total != 320000 {
		t.Fatalf("receipt %d items, total %d (%s)", len(rc.Items), rc.Total, rec.Body.String())
	}
	for _, it := range rc.Items {
		if it["name"] == "Sữa chua (lốc 4)" {
			it["ownerId"] = me.User.ID
		}
	}
	var conf struct {
		Created      int
		SharedAmount int64
		Expense      store.Expense
	}
	if code := c.do("POST", rp("/receipts/confirm"), map[string]any{"receiptUrl": rc.ReceiptURL, "items": rc.Items}, &conf); code != 201 {
		t.Fatalf("confirm %d", code)
	}
	if conf.Created != 8 || conf.SharedAmount != 300000 || len(conf.Expense.Shares) != 4 {
		t.Fatalf("confirm %+v", conf)
	}
	for _, s := range conf.Expense.Shares {
		if s.Amount != 75000 {
			t.Fatalf("share %+v", s)
		}
	}

	// 3. Lan xem thông báo rau muống.
	c.login("lan@demo.vn")
	var al struct{ Alerts []alertOut }
	c.do("GET", rp("/alerts"), nil, &al)
	if al.Alerts[0].Title != "Rau muống sẽ hết hạn vào ngày mai" || al.Alerts[0].Body != "Nấu ngay: Rau muống xào tỏi" {
		t.Fatalf("alert %+v", al.Alerts[0])
	}

	// 4. Hồ sơ BMI của Lan.
	var h healthOut
	c.do("PUT", "/api/me/health", map[string]any{"heightCm": 158, "weightKg": 52, "age": 20, "sex": "female", "activityLevel": 2, "goal": "lose"}, &h)
	if h.Computed == nil || h.Computed.BMI != 20.8 || h.Computed.TDEE != 1714 || h.Computed.Target != 1414 || h.Computed.BMR != 1247 {
		t.Fatalf("health %+v", h.Computed)
	}

	// 5. Gợi ý bữa tối Lan + Tuấn.
	var lan, tuan uint
	for _, m := range home.Members {
		if m.Name == "Lan" {
			lan = m.ID
		}
		if m.Name == "Tuấn" {
			tuan = m.ID
		}
	}
	var sg struct {
		Menu      menu
		Remaining int
	}
	c.do("POST", rp("/suggestions"), map[string]any{"meal": "dinner", "eaterIds": []uint{lan, tuan}}, &sg)
	want := []string{"Rau muống xào tỏi", "Đậu phụ sốt cà chua", "Canh trứng cà chua"}
	if len(sg.Menu.Dishes) != 3 || sg.Remaining != 2 || sg.Menu.MenuKcal != 590 {
		t.Fatalf("suggest %+v", sg)
	}
	for i, d := range sg.Menu.Dishes {
		if d.Name != want[i] {
			t.Fatalf("dish %d = %s", i, d.Name)
		}
	}
	kcal := map[uint]int{}
	for _, e := range sg.Menu.Eaters {
		kcal[e.ID] = e.Kcal
		if e.ID == tuan && e.Target != nil {
			t.Fatal("lộ mục tiêu của Tuấn")
		}
	}
	if kcal[lan] != 382 || kcal[tuan] != 617 {
		t.Fatalf("kcal %v", kcal)
	}
	// Mở lại cùng kết quả không tính lượt.
	c.do("POST", rp("/suggestions"), map[string]any{"meal": "dinner", "eaterIds": []uint{tuan, lan}}, &sg)
	if sg.Remaining != 2 {
		t.Fatalf("remaining %d", sg.Remaining)
	}
	tofu := sg.Menu.Dishes[1].ID
	var detail struct {
		Eaters []eaterOut
		Dish   dishOut
	}
	c.do("GET", fmt.Sprintf("/api/recipes/%d?room=%d&eaters=%d,%d&meal=dinner&k=590", tofu, room, lan, tuan), nil, &detail)
	if len(detail.Eaters) != 2 || detail.Eaters[0].Portion == "" {
		t.Fatalf("detail %+v", detail.Eaters)
	}
	t.Logf("Khẩu phần: %s / %s", detail.Eaters[0].Portion, detail.Eaters[1].Portion)
	var cook struct {
		Deducted, Added int
		Message         string
	}
	c.do("POST", rp("/cook"), map[string]any{"recipeId": tofu, "eaterIds": []uint{lan, tuan}, "meal": "dinner", "menuKcal": 590}, &cook)
	if cook.Deducted != 2 || cook.Added != 1 {
		t.Fatalf("cook %+v", cook)
	}
	var items struct{ Items []itemOut }
	c.do("GET", rp("/items"), nil, &items)
	for _, it := range items.Items {
		if it.Name == "Đậu phụ" && it.Quantity != 2 {
			t.Fatalf("đậu phụ còn %v", it.Quantity)
		}
		if it.Name == "Cà chua" && it.Quantity != 745 {
			t.Fatalf("cà chua còn %v", it.Quantity)
		}
	}

	// 6. Chia tiền.
	var bl struct {
		Total     int64
		PerPerson int64
		Members   []struct {
			Name    string
			Balance int64
		}
		Transfers []struct {
			From, To uint
			Amount   int64
		}
	}
	c.do("GET", rp("/balances"), nil, &bl)
	wantBal := map[string]int64{"Minh": 750000, "Lan": -50000, "Tuấn": -250000, "Hà": -450000}
	if bl.Total != 1800000 || bl.PerPerson != 450000 || len(bl.Transfers) != 3 {
		t.Fatalf("balances %+v", bl)
	}
	for _, m := range bl.Members {
		if wantBal[m.Name] != m.Balance {
			t.Fatalf("balance %s = %d", m.Name, m.Balance)
		}
	}
	amounts := []int64{450000, 250000, 50000}
	for i, tr := range bl.Transfers {
		if tr.Amount != amounts[i] || tr.To != me.User.ID {
			t.Fatalf("transfers %+v", bl.Transfers)
		}
	}

	// 7. Đi chợ: có hành lá, đặt qua Đối tác A 172.000đ.
	var sh struct {
		Items    []store.ShoppingItem
		Partners []partnerQuote
	}
	c.do("GET", rp("/shopping"), nil, &sh)
	found := false
	for _, it := range sh.Items {
		if it.Name == "Hành lá" && it.Source == "Món: Đậu phụ sốt cà chua" {
			found = true
		}
	}
	if !found || sh.Partners[0].Total != 172000 {
		t.Fatalf("shopping %+v", sh)
	}
	c.do("POST", rp("/orders"), map[string]any{"partnerId": "A"}, nil)
	c.do("GET", rp("/balances"), nil, &bl)
	if bl.Total != 1972000 {
		t.Fatalf("total after order %d", bl.Total)
	}

	// Riêng tư: Minh không đọc được BMI của Lan.
	c.login("minh@demo.vn")
	var mh healthOut
	c.do("GET", "/api/me/health", nil, &mh)
	if mh.Profile != nil {
		t.Fatal("Minh không được có hồ sơ")
	}
	sg.Menu = menu{}
	c.do("POST", rp("/suggestions"), map[string]any{"meal": "dinner", "eaterIds": []uint{lan}}, &sg)
	for _, e := range sg.Menu.Eaters {
		if e.Target != nil {
			t.Fatal("lộ mục tiêu của Lan cho Minh")
		}
	}
	// Admin
	if code := c.do("GET", "/api/admin/recipes", nil, nil); code != 403 {
		t.Fatalf("admin guard %d", code)
	}
	// Người ngoài phòng.
	c.login("admin@demo.vn")
	if code := c.do("GET", rp("/items"), nil, nil); code != 403 {
		t.Fatalf("room guard %d", code)
	}
}
