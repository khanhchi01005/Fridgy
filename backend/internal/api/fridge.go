package api

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/go-chi/chi/v5"
	"gorm.io/gorm"

	"tulanhchung/internal/logic"
	"tulanhchung/internal/store"
)

type itemOut struct {
	store.FridgeItem
	Expiry       logic.ExpiryStatus `json:"expiry"`
	QuantityText string             `json:"quantityText"`
}

func (s *Server) toItemOut(it store.FridgeItem) itemOut {
	return itemOut{FridgeItem: it, Expiry: logic.Expiry(logic.DaysUntil(s.Today(), it.ExpiresOn)), QuantityText: formatQty(it.Quantity, it.Unit)}
}

func validCompartment(c string) string {
	switch c {
	case "fridge", "freezer", "dry":
		return c
	}
	return "fridge"
}

func (s *Server) handleListItems(w http.ResponseWriter, r *http.Request) {
	me, room := userID(r), roomID(r)
	q := s.DB.Where("room_id = ? AND status = ?", room, "active")
	if c := r.URL.Query().Get("compartment"); c != "" && c != "all" {
		q = q.Where("compartment = ?", c)
	}
	switch r.URL.Query().Get("filter") {
	case "shared":
		q = q.Where("owner_id IS NULL")
	case "mine":
		q = q.Where("owner_id = ?", me)
	case "expiring":
		q = q.Where("(owner_id IS NULL OR owner_id = ?) AND expires_on <= ?", me, logic.AddDays(s.Today(), 3))
	}
	var items []store.FridgeItem
	q.Order("expires_on, id").Find(&items)
	out := make([]itemOut, 0, len(items))
	for _, it := range items {
		out = append(out, s.toItemOut(it))
	}
	writeJSON(w, 200, map[string]any{"items": out, "today": s.Today()})
}

type newItem struct {
	Name        string  `json:"name"`
	CatalogID   *uint   `json:"catalogId"`
	Quantity    float64 `json:"quantity"`
	Unit        string  `json:"unit"`
	Compartment string  `json:"compartment"`
	ExpiresOn   string  `json:"expiresOn"`
	OwnerID     *uint   `json:"ownerId"`
	Price       int64   `json:"price"`
	Selected    *bool   `json:"selected"`
}

// resolveCatalog tìm danh mục theo id hoặc theo tên/bí danh.
func resolveCatalog(db *gorm.DB, id *uint, name string) *store.FoodCatalog {
	var c store.FoodCatalog
	if id != nil && *id > 0 {
		if db.First(&c, *id).Error == nil {
			return &c
		}
	}
	n := strings.ToLower(strings.TrimSpace(name))
	if n == "" {
		return nil
	}
	var all []store.FoodCatalog
	db.Find(&all)
	for _, x := range all {
		if strings.ToLower(x.Name) == n {
			return &x
		}
	}
	// Khớp theo tên bắt đầu bằng tên danh mục (vd "Gạo ST25 3 kg" -> "Gạo") hoặc bí danh.
	var best *store.FoodCatalog
	bestLen := 0
	for i := range all {
		x := all[i]
		cands := append([]string{strings.ToLower(x.Name)}, strings.Split(strings.ToLower(x.Aliases), ",")...)
		for _, a := range cands {
			a = strings.TrimSpace(a)
			if a != "" && strings.HasPrefix(n, a) && len(a) > bestLen {
				best, bestLen = &all[i], len(a)
			}
		}
	}
	return best
}

func (s *Server) makeItem(db *gorm.DB, room uint, in newItem) (store.FridgeItem, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return store.FridgeItem{}, fmt.Errorf("Hãy nhập tên món")
	}
	it := store.FridgeItem{RoomID: room, Name: name, Quantity: in.Quantity, Unit: in.Unit, Compartment: in.Compartment, ExpiresOn: in.ExpiresOn,
		OwnerID: in.OwnerID, Status: "active", Price: in.Price, BoughtOn: s.Today()}
	if c := resolveCatalog(db, in.CatalogID, name); c != nil {
		id := c.ID
		it.CatalogID = &id
		it.Icon = c.Icon
		if it.Unit == "" {
			it.Unit = c.Unit
		}
		if it.Compartment == "" {
			it.Compartment = c.Compartment
		}
		if it.ExpiresOn == "" {
			it.ExpiresOn = logic.AddDays(s.Today(), c.DefaultDays)
		}
	}
	if it.Quantity <= 0 {
		it.Quantity = 1
	}
	if it.Unit == "" {
		it.Unit = "phần"
	}
	if it.Icon == "" {
		it.Icon = "🛒"
	}
	it.Compartment = validCompartment(it.Compartment)
	if it.ExpiresOn == "" {
		it.ExpiresOn = logic.AddDays(s.Today(), 7)
	}
	if it.OwnerID != nil && (*it.OwnerID == 0 || !s.isMember(room, *it.OwnerID)) {
		it.OwnerID = nil
	}
	return it, db.Create(&it).Error
}

func (s *Server) handleAddItem(w http.ResponseWriter, r *http.Request) {
	var in newItem
	if err := readJSON(r, &in); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	me, room := userID(r), roomID(r)
	var created store.FridgeItem
	err := s.DB.Transaction(func(tx *gorm.DB) error {
		it, err := s.makeItem(tx, room, in)
		if err != nil {
			return err
		}
		created = it
		// Đồ chung có giá: ghi vào Chia tiền, chia đều cả phòng.
		if it.OwnerID == nil && it.Price > 0 {
			ids := memberIDs(s.members(room))
			_, err = store.CreateExpense(tx, room, me, "Mua "+it.Name, it.Price, "manual", "", s.Now(), logic.EqualShares(it.Price, ids, me))
		}
		return err
	})
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 201, s.toItemOut(created))
}

func (s *Server) handlePatchItem(w http.ResponseWriter, r *http.Request) {
	var it store.FridgeItem
	if err := s.DB.First(&it, parseID(chi.URLParam(r, "itemID"))).Error; err != nil {
		writeErr(w, 404, "Không tìm thấy món")
		return
	}
	if !s.isMember(it.RoomID, userID(r)) {
		writeErr(w, 403, "Bạn không phải thành viên phòng này")
		return
	}
	var body struct {
		Quantity    *float64 `json:"quantity"`
		ExpiresOn   *string  `json:"expiresOn"`
		Compartment *string  `json:"compartment"`
		Shared      *bool    `json:"shared"`
		OwnerID     *uint    `json:"ownerId"`
		Status      *string  `json:"status"`
	}
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	upd := map[string]any{}
	if body.Quantity != nil && *body.Quantity >= 0 {
		upd["quantity"] = *body.Quantity
	}
	if body.ExpiresOn != nil && logic.DaysUntil(s.Today(), *body.ExpiresOn) != 9999 {
		upd["expires_on"] = *body.ExpiresOn
	}
	if body.Compartment != nil {
		upd["compartment"] = validCompartment(*body.Compartment)
	}
	if body.Shared != nil {
		if *body.Shared {
			upd["owner_id"] = nil
		} else {
			owner := userID(r)
			if body.OwnerID != nil && s.isMember(it.RoomID, *body.OwnerID) {
				owner = *body.OwnerID
			}
			upd["owner_id"] = owner
		}
	}
	if body.Status != nil {
		switch *body.Status {
		case "active", "used_up", "discarded":
			upd["status"] = *body.Status
			upd["status_on"] = s.Today()
		default:
			writeErr(w, 400, "Trạng thái không hợp lệ")
			return
		}
	}
	if len(upd) > 0 {
		s.DB.Model(&store.FridgeItem{}).Where("id = ?", it.ID).Updates(upd)
	}
	s.DB.First(&it, it.ID)
	writeJSON(w, 200, s.toItemOut(it))
}

func (s *Server) handleCatalog(w http.ResponseWriter, r *http.Request) {
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	var all []store.FoodCatalog
	s.DB.Order("name").Find(&all)
	out := []store.FoodCatalog{}
	for _, c := range all {
		if q == "" || strings.Contains(strings.ToLower(c.Name), q) || strings.Contains(strings.ToLower(c.Aliases), q) {
			out = append(out, c)
		}
	}
	writeJSON(w, 200, out)
}

// ---------- Hóa đơn ----------

type receiptItem struct {
	Name        string  `json:"name"`
	CatalogID   *uint   `json:"catalogId"`
	Quantity    float64 `json:"quantity"`
	Unit        string  `json:"unit"`
	Price       int64   `json:"price"`
	ExpiresOn   string  `json:"expiresOn"`
	Compartment string  `json:"compartment"`
	Icon        string  `json:"icon"`
}

type sampleLine struct {
	name, catalog string
	qty           float64
	unit          string
	price         int64
	days          int
}

// Kết quả "nhận diện" mẫu cố định khi không có VISION_API_KEY.
var sampleReceipt = []sampleLine{
	{"Thịt ba chỉ", "Thịt ba chỉ", 300, "g", 45000, 3},
	{"Trứng gà", "Trứng gà", 10, "quả", 35000, 14},
	{"Cà chua", "Cà chua", 1000, "g", 25000, 7},
	{"Sữa chua (lốc 4)", "Sữa chua", 4, "hộp", 20000, 14},
	{"Tỏi", "Tỏi", 200, "g", 15000, 30},
	{"Gạo ST25", "Gạo", 3000, "g", 90000, 180},
	{"Dầu ăn", "Dầu ăn", 1000, "ml", 70000, 180},
	{"Bánh mì", "Bánh mì", 4, "ổ", 20000, 2},
}

func (s *Server) sampleItems() []receiptItem {
	var out []receiptItem
	for _, l := range sampleReceipt {
		ri := receiptItem{Name: l.name, Quantity: l.qty, Unit: l.unit, Price: l.price, ExpiresOn: logic.AddDays(s.Today(), l.days)}
		if c := resolveCatalog(s.DB, nil, l.catalog); c != nil {
			id := c.ID
			ri.CatalogID, ri.Compartment, ri.Icon = &id, c.Compartment, c.Icon
		}
		out = append(out, ri)
	}
	return out
}

func randomName(ext string) string {
	b := make([]byte, 8)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b) + ext
}

func (s *Server) handleReceipt(w http.ResponseWriter, r *http.Request) {
	if err := r.ParseMultipartForm(12 << 20); err != nil {
		writeErr(w, 400, "Ảnh quá lớn hoặc không hợp lệ (tối đa 12 MB)")
		return
	}
	f, hdr, err := r.FormFile("file")
	if err != nil {
		writeErr(w, 400, "Hãy chọn ảnh hóa đơn")
		return
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil {
		writeErr(w, 400, "Không đọc được ảnh")
		return
	}
	ext := strings.ToLower(filepath.Ext(hdr.Filename))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp", ".gif":
	default:
		ext = ".jpg"
	}
	_ = os.MkdirAll(s.Cfg.UploadDir, 0o755)
	name := randomName(ext)
	if err := os.WriteFile(filepath.Join(s.Cfg.UploadDir, name), data, 0o644); err != nil {
		writeErr(w, 500, "Không lưu được ảnh")
		return
	}
	source := "sample"
	items := s.sampleItems()
	if s.Cfg.VisionAPIKey != "" {
		if lines, err := recognizeReceipt(r.Context(), s.Cfg.VisionAPIKey, data, http.DetectContentType(data)); err == nil && len(lines) > 0 {
			items = nil
			for _, l := range lines {
				ri := receiptItem{Name: l.Name, Quantity: l.Quantity, Unit: l.Unit, Price: l.Price}
				days := 7
				if c := resolveCatalog(s.DB, nil, l.Name); c != nil {
					id := c.ID
					ri.CatalogID, ri.Compartment, ri.Icon, days = &id, c.Compartment, c.Icon, c.DefaultDays
					if ri.Unit == "" {
						ri.Unit = c.Unit
					}
				}
				ri.ExpiresOn = logic.AddDays(s.Today(), days)
				items = append(items, ri)
			}
			source = "ai"
		}
	}
	var total int64
	for _, it := range items {
		total += it.Price
	}
	writeJSON(w, 200, map[string]any{"receiptUrl": "/api/uploads/" + name, "items": items, "total": total, "source": source})
}

func (s *Server) handleReceiptConfirm(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ReceiptURL string    `json:"receiptUrl"`
		Items      []newItem `json:"items"`
	}
	if err := readJSON(r, &body); err != nil {
		writeErr(w, 400, "Dữ liệu không hợp lệ")
		return
	}
	me, room := userID(r), roomID(r)
	var created int
	var shared int64
	var exp *store.Expense
	err := s.DB.Transaction(func(tx *gorm.DB) error {
		for _, in := range body.Items {
			if in.Selected != nil && !*in.Selected {
				continue
			}
			it, err := s.makeItem(tx, room, in)
			if err != nil {
				return err
			}
			created++
			if it.OwnerID == nil {
				shared += it.Price
			}
		}
		if created == 0 {
			return fmt.Errorf("Chưa chọn món nào")
		}
		// Chỉ phần đồ chung ghi vào Chia tiền; người trả là người đang đăng nhập, chia đều cả phòng.
		if shared > 0 {
			ids := memberIDs(s.members(room))
			var err error
			exp, err = store.CreateExpense(tx, room, me, fmt.Sprintf("Hóa đơn đi chợ (%d món)", created), shared, "receipt", body.ReceiptURL, s.Now(),
				logic.EqualShares(shared, ids, me))
			return err
		}
		return nil
	})
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 201, map[string]any{"created": created, "sharedAmount": shared, "expense": exp})
}
