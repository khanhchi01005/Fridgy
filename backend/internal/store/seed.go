package store

import (
	"fmt"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"tulanhchung/internal/logic"
)

type catSeed struct {
	Name, Aliases, Compartment, Unit, Icon string
	Days                                   int
}

// Danh mục thực phẩm (A2): gợi ý tên, đơn vị, ngăn và hạn dùng mặc định.
var catalogSeed = []catSeed{
	{"Rau muống", "rau muong", "fridge", "bó", "🥬", 2},
	{"Sữa tươi 1L", "sua tuoi,sữa", "fridge", "hộp", "🥛", 7},
	{"Đậu phụ", "dau phu,đậu hũ,tofu", "fridge", "bìa", "🧈", 3},
	{"Cà rốt", "ca rot", "fridge", "củ", "🥕", 10},
	{"Bắp cải", "bap cai", "fridge", "cây", "🥬", 7},
	{"Dưa hấu", "dua hau", "fridge", "quả", "🍉", 4},
	{"Mì gói", "mi goi,mì tôm", "dry", "gói", "🍜", 180},
	{"Cá rô phi", "ca ro phi,cá", "freezer", "con", "🐟", 30},
	{"Thịt ba chỉ", "thit ba chi,ba rọi", "fridge", "g", "🥓", 3},
	{"Trứng gà", "trung,trứng", "fridge", "quả", "🥚", 14},
	{"Cà chua", "ca chua", "fridge", "g", "🍅", 7},
	{"Sữa chua", "sua chua,yaourt", "fridge", "hộp", "🍶", 14},
	{"Tỏi", "toi", "dry", "g", "🧄", 30},
	{"Gạo", "gao,gạo ST25", "dry", "g", "🍚", 180},
	{"Dầu ăn", "dau an", "dry", "ml", "🫗", 180},
	{"Bánh mì", "banh mi", "dry", "ổ", "🥖", 2},
	{"Hành lá", "hanh la", "fridge", "g", "🌿", 5},
	{"Hành tím", "hanh tim", "dry", "g", "🧅", 30},
	{"Dứa", "dua,thơm", "fridge", "quả", "🍍", 5},
	{"Rau thơm", "rau thom", "fridge", "g", "🌿", 3},
	{"Rau cải", "rau cai,cải ngọt", "fridge", "bó", "🥬", 3},
	{"Thịt bò", "thit bo", "fridge", "g", "🥩", 3},
	{"Dưa cải", "dua cai,dưa chua", "fridge", "g", "🥒", 14},
	{"Thịt băm", "thit bam,thịt xay", "fridge", "g", "🥩", 2},
	{"Thịt gà", "thit ga,gà", "fridge", "g", "🍗", 3},
	{"Gừng", "gung", "dry", "g", "🫚", 30},
	{"Sả", "sa", "fridge", "cây", "🌾", 14},
	{"Dưa chuột", "dua chuot,dưa leo", "fridge", "quả", "🥒", 7},
	{"Muối", "muoi", "dry", "g", "🧂", 365},
	{"Đường", "duong", "dry", "g", "🧂", 365},
	{"Nước mắm", "nuoc mam", "dry", "ml", "🫙", 365},
	{"Hạt nêm", "hat nem", "dry", "g", "🧂", 365},
	{"Xúc xích", "xuc xich", "fridge", "gói", "🌭", 10},
	{"Táo", "tao", "fridge", "quả", "🍎", 14},
	{"Chuối", "chuoi", "dry", "quả", "🍌", 4},
}

type ingSeed struct {
	Name     string
	Amount   float64
	Required bool
	Main     bool
}

type recipeSeed struct {
	Name, Icon, Meals, Status, Source string
	Minutes, Kcal                     int
	Cost                              int64
	PortionLabel                      string
	PortionPer                        float64
	Ings                              []ingSeed
	Steps                             []string
}

const ld = "lunch,dinner"

var recipeSeeds = []recipeSeed{
	{"Rau muống xào tỏi", "🥬", ld, "approved", "Đội ngũ Fridgy", 15, 120, 8000, "gắp rau", 5,
		[]ingSeed{{"Rau muống", 0.5, true, true}, {"Tỏi", 10, true, false}},
		[]string{"Nhặt rau muống, rửa sạch, để ráo.", "Đập dập tỏi, phi thơm với dầu ăn.", "Cho rau vào xào lửa lớn 2–3 phút, nêm hạt nêm và nước mắm.", "Tắt bếp, rắc thêm tỏi phi và dọn ra đĩa."}},
	{"Đậu phụ sốt cà chua", "🍅", ld, "approved", "Đội ngũ Fridgy", 20, 310, 18000, "miếng đậu", 3,
		[]ingSeed{{"Đậu phụ", 1, true, true}, {"Cà chua", 150, true, false}, {"Hành lá", 10, false, false}},
		[]string{"Cắt đậu phụ thành miếng vừa ăn, chiên vàng hai mặt.", "Cà chua thái múi cau, xào nhuyễn với dầu ăn.", "Nêm nước mắm, đường, hạt nêm rồi cho đậu vào đun nhỏ lửa 5 phút.", "Rắc hành lá thái nhỏ (nếu có) và tắt bếp."}},
	{"Canh trứng cà chua", "🥚", ld, "approved", "Đội ngũ Fridgy", 15, 160, 10000, "bát canh", 1,
		[]ingSeed{{"Trứng gà", 1, true, true}, {"Cà chua", 100, true, false}},
		[]string{"Cà chua thái múi cau, xào sơ với dầu ăn.", "Thêm nước, đun sôi, nêm muối và hạt nêm.", "Đánh tan trứng, đổ từ từ vào nồi và khuấy nhẹ.", "Đun sôi lại rồi tắt bếp."}},
	{"Thịt kho trứng", "🍖", ld, "approved", "Đội ngũ Fridgy", 45, 520, 32000, "miếng thịt", 4,
		[]ingSeed{{"Thịt ba chỉ", 150, true, true}, {"Trứng gà", 1, true, false}, {"Hành tím", 10, true, false}},
		[]string{"Luộc trứng, bóc vỏ.", "Thịt thái miếng, ướp hành tím, nước mắm, đường 15 phút.", "Đảo thịt săn lại, thêm nước và trứng, kho nhỏ lửa 30 phút."}},
	{"Thịt ba chỉ rang cháy cạnh", "🥓", ld, "approved", "Đội ngũ Fridgy", 25, 430, 28000, "miếng thịt", 5,
		[]ingSeed{{"Thịt ba chỉ", 150, true, true}, {"Hành tím", 10, true, false}},
		[]string{"Thịt thái mỏng, rang trên chảo nóng đến khi ra mỡ.", "Thêm hành tím, nước mắm, đường, đảo đến khi cháy cạnh."}},
	{"Canh chua cá", "🐟", ld, "approved", "Đội ngũ Fridgy", 30, 230, 25000, "bát canh", 1,
		[]ingSeed{{"Cá rô phi", 0.5, true, true}, {"Dứa", 0.25, true, false}, {"Cà chua", 80, true, false}, {"Rau thơm", 5, false, false}},
		[]string{"Cá làm sạch, cắt khúc.", "Xào cà chua và dứa, thêm nước đun sôi.", "Cho cá vào nấu chín, nêm nước mắm, rắc rau thơm."}},
	{"Mì xào rau cải", "🍜", ld, "approved", "Đội ngũ Fridgy", 15, 450, 15000, "đĩa", 1,
		[]ingSeed{{"Mì gói", 1, true, true}, {"Rau cải", 0.5, true, false}, {"Trứng gà", 1, true, false}},
		[]string{"Trụng mì qua nước sôi, để ráo.", "Xào trứng, thêm rau cải và mì, nêm vừa ăn."}},
	{"Cơm rang dưa bò", "🍛", ld, "approved", "Đội ngũ Fridgy", 25, 580, 30000, "đĩa", 1,
		[]ingSeed{{"Thịt bò", 80, true, true}, {"Gạo", 100, true, false}, {"Dưa cải", 50, true, false}},
		[]string{"Nấu cơm, để nguội.", "Xào bò tái, xào dưa cải.", "Rang cơm, trộn bò và dưa cải."}},
	{"Canh bắp cải thịt băm", "🥣", ld, "approved", "Đội ngũ Fridgy", 20, 150, 15000, "bát canh", 1,
		[]ingSeed{{"Bắp cải", 0.25, true, true}, {"Thịt băm", 50, true, false}},
		[]string{"Xào sơ thịt băm.", "Thêm nước, đun sôi, cho bắp cải thái nhỏ vào nấu chín."}},
	{"Đậu phụ nhồi thịt", "🧈", ld, "approved", "Đội ngũ Fridgy", 35, 380, 22000, "miếng đậu", 2,
		[]ingSeed{{"Đậu phụ", 1, true, true}, {"Thịt băm", 60, true, false}, {"Hành lá", 10, false, false}},
		[]string{"Khoét ruột đậu, nhồi thịt băm đã ướp.", "Chiên vàng rồi sốt cùng nước mắm, rắc hành lá."}},
	{"Gà kho gừng", "🍗", ld, "approved", "Đội ngũ Fridgy", 40, 420, 35000, "miếng gà", 4,
		[]ingSeed{{"Thịt gà", 150, true, true}, {"Gừng", 10, true, false}},
		[]string{"Gà chặt miếng, ướp gừng, nước mắm, đường.", "Kho nhỏ lửa đến khi nước sánh lại."}},
	{"Cá rô phi chiên", "🐠", ld, "approved", "Đội ngũ Fridgy", 25, 350, 20000, "miếng cá", 2,
		[]ingSeed{{"Cá rô phi", 0.5, true, true}, {"Sả", 1, true, false}},
		[]string{"Cá làm sạch, khứa mình, ướp sả băm.", "Chiên vàng giòn hai mặt."}},
	{"Bánh mì trứng ốp la", "🍳", "breakfast", "approved", "Đội ngũ Fridgy", 10, 380, 12000, "ổ bánh", 1,
		[]ingSeed{{"Bánh mì", 1, true, true}, {"Trứng gà", 2, true, false}, {"Dưa chuột", 0.5, false, false}},
		[]string{"Ốp la trứng.", "Kẹp trứng và dưa chuột vào bánh mì."}},
	{"Cháo trứng", "🥣", "breakfast", "approved", "Đội ngũ Fridgy", 30, 280, 8000, "bát cháo", 1,
		[]ingSeed{{"Gạo", 50, true, true}, {"Trứng gà", 1, true, false}, {"Hành lá", 5, false, false}},
		[]string{"Nấu gạo thành cháo nhừ.", "Đánh trứng, đổ vào cháo, khuấy đều, rắc hành lá."}},
	{"Mì trứng", "🍜", "breakfast", "approved", "Đội ngũ Fridgy", 10, 420, 9000, "bát mì", 1,
		[]ingSeed{{"Mì gói", 1, true, true}, {"Trứng gà", 1, true, false}, {"Rau cải", 0.25, false, false}},
		[]string{"Đun sôi nước, cho mì và gia vị.", "Đập trứng vào, thêm rau cải, đun 1 phút."}},
	{"Salad dưa chuột trứng", "🥗", "lunch,dinner", "pending", "Người dùng Lan", 10, 180, 12000, "đĩa", 1,
		[]ingSeed{{"Dưa chuột", 1, true, true}, {"Trứng gà", 1, true, false}},
		[]string{"Thái dưa chuột, trộn với trứng luộc."}},
	{"Bò xào cần tỏi", "🥩", ld, "needs_fix", "Đối tác A", 20, 0, 40000, "đĩa", 1,
		[]ingSeed{{"Thịt bò", 100, true, true}, {"Tỏi", 10, true, false}},
		[]string{"Xào bò với tỏi."}},
}

// Reset xóa toàn bộ dữ liệu và seed lại theo ngày demo D.
func Reset(db *gorm.DB, demoDate string) error {
	if err := db.Migrator().DropTable(AllModels()...); err != nil {
		return err
	}
	if err := db.AutoMigrate(AllModels()...); err != nil {
		return err
	}
	return db.Transaction(func(tx *gorm.DB) error { return seed(tx, demoDate) })
}

func seed(tx *gorm.DB, D string) error {
	hash, _ := bcrypt.GenerateFromPassword([]byte("demo123"), bcrypt.DefaultCost)
	users := []User{
		{Name: "Minh", Email: "minh@demo.vn", AvatarColor: "#3B7DD8"},
		{Name: "Lan", Email: "lan@demo.vn", AvatarColor: "#D96BA0"},
		{Name: "Tuấn", Email: "tuan@demo.vn", AvatarColor: "#E0A100"},
		{Name: "Hà", Email: "ha@demo.vn", AvatarColor: "#7A5CC7"},
		{Name: "Admin", Email: "admin@demo.vn", AvatarColor: "#1F6E4A", IsAdmin: true},
	}
	for i := range users {
		users[i].PasswordHash = string(hash)
	}
	if err := tx.Create(&users).Error; err != nil {
		return err
	}
	minh, lan, tuan, ha := users[0].ID, users[1].ID, users[2].ID, users[3].ID

	day, _ := time.Parse(logic.DateLayout, D)
	at := func(daysAgo int) time.Time {
		t := day.AddDate(0, 0, -daysAgo)
		first := time.Date(day.Year(), day.Month(), 1, 0, 0, 0, 0, time.UTC)
		if t.Before(first) {
			t = first
		}
		return t.Add(5 * time.Hour) // 12:00 giờ Việt Nam
	}

	room := Room{Name: "Phòng 302 – Nhà trọ Cầu Giấy", InviteCode: "TLC-302"}
	if err := tx.Create(&room).Error; err != nil {
		return err
	}
	for i, u := range []uint{minh, lan, tuan, ha} {
		tx.Create(&RoomMember{RoomID: room.ID, UserID: u, JoinedAt: at(30 - i)})
	}

	// Chỉ Tuấn có sẵn hồ sơ BMI.
	tx.Create(&HealthProfile{UserID: tuan, HeightCm: 168, WeightKg: 48, Age: 18, Sex: "male", ActivityLevel: 2, Goal: logic.GoalGain, UpdatedAt: at(5)})

	cat := map[string]uint{}
	for _, c := range catalogSeed {
		fc := FoodCatalog{Name: c.Name, Aliases: c.Aliases, DefaultDays: c.Days, Compartment: c.Compartment, Unit: c.Unit, Icon: c.Icon}
		if err := tx.Create(&fc).Error; err != nil {
			return err
		}
		cat[c.Name] = fc.ID
	}
	icon := map[string]string{}
	for _, c := range catalogSeed {
		icon[c.Name] = c.Icon
	}

	type fs struct {
		name        string
		qty         float64
		unit, comp  string
		days        int
		owner       *uint
		boughtAgo   int
	}
	haID := ha
	items := []fs{
		{"Rau muống", 1, "bó", "fridge", 1, nil, 2},
		{"Sữa tươi 1L", 1, "hộp", "fridge", 1, nil, 5},
		{"Đậu phụ", 4, "bìa", "fridge", 2, nil, 1},
		{"Cà rốt", 3, "củ", "fridge", 6, nil, 3},
		{"Bắp cải", 1, "cây", "fridge", 5, nil, 2},
		{"Dưa hấu", 0.5, "quả", "fridge", 3, &haID, 1},
		{"Mì gói", 10, "gói", "dry", 90, nil, 10},
		{"Cá rô phi", 2, "con", "freezer", 20, nil, 7},
	}
	for _, it := range items {
		id := cat[it.name]
		fi := FridgeItem{RoomID: room.ID, CatalogID: &id, Name: it.name, Quantity: it.qty, Unit: it.unit, Compartment: it.comp,
			BoughtOn: logic.AddDays(D, -it.boughtAgo), ExpiresOn: logic.AddDays(D, it.days), OwnerID: it.owner, Status: "active", Icon: icon[it.name]}
		if err := tx.Create(&fi).Error; err != nil {
			return err
		}
	}

	members := []uint{minh, lan, tuan, ha}
	type es struct {
		desc   string
		payer  uint
		amount int64
		ago    int
	}
	for _, e := range []es{
		{"Đi chợ đầu tháng", minh, 440000, 24},
		{"Đi chợ giữa tháng", minh, 260000, 14},
		{"Rau, thịt cuối tuần", minh, 200000, 9},
		{"Trứng, rau", lan, 240000, 12},
		{"Đi chợ tuần 3", lan, 160000, 6},
		{"Mì, gia vị", tuan, 200000, 4},
	} {
		if _, err := CreateExpense(tx, room.ID, e.payer, e.desc, e.amount, "manual", "", at(e.ago), logic.EqualShares(e.amount, members, e.payer)); err != nil {
			return err
		}
	}

	for _, s := range []ShoppingItem{
		{Name: "Sữa tươi 1L", Quantity: "1 hộp", Source: "Sắp hết trong tủ", AddedBy: minh},
		{Name: "Nước mắm", Quantity: "1 chai", Source: "Lan thêm", AddedBy: lan},
		{Name: "Thịt băm", Quantity: "500 g", Source: "Minh thêm", AddedBy: minh},
		{Name: "Hành tím", Quantity: "100 g", Source: "Món: Thịt kho trứng", AddedBy: tuan},
	} {
		s.RoomID = room.ID
		s.CreatedAt = at(1)
		tx.Create(&s)
	}

	for _, r := range recipeSeeds {
		rec := Recipe{Name: r.Name, Icon: r.Icon, Minutes: r.Minutes, CostPerServing: r.Cost, KcalPerServing: r.Kcal, Meals: r.Meals,
			Steps: strings.Join(r.Steps, "\n"), Status: r.Status, Source: r.Source, PortionLabel: r.PortionLabel, PortionPerServing: r.PortionPer}
		if err := tx.Create(&rec).Error; err != nil {
			return err
		}
		for _, ing := range r.Ings {
			cid, ok := cat[ing.Name]
			if !ok {
				return fmt.Errorf("thiếu danh mục %s", ing.Name)
			}
			var unit string
			for _, c := range catalogSeed {
				if c.Name == ing.Name {
					unit = c.Unit
				}
			}
			tx.Create(&RecipeIngredient{RecipeID: rec.ID, CatalogID: cid, Amount: ing.Amount, Unit: unit, Required: ing.Required, IsMain: ing.Main})
		}
	}
	return nil
}

// CreateExpense tạo khoản chi kèm các phần chia (dùng chung cho seed, hóa đơn, đặt online).
func CreateExpense(tx *gorm.DB, roomID, payer uint, desc string, amount int64, source, receipt string, at time.Time, shares map[uint]int64) (*Expense, error) {
	e := Expense{RoomID: roomID, PayerID: payer, Description: desc, Amount: amount, Source: source, ReceiptURL: receipt, CreatedAt: at}
	if err := tx.Create(&e).Error; err != nil {
		return nil, err
	}
	for u, a := range shares {
		s := ExpenseShare{ExpenseID: e.ID, UserID: u, Amount: a}
		if err := tx.Create(&s).Error; err != nil {
			return nil, err
		}
		e.Shares = append(e.Shares, s)
	}
	return &e, nil
}
