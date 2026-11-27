package store

import "time"

// 13 bảng của demo. Ngày (hạn dùng, ngày mua...) lưu dạng chuỗi YYYY-MM-DD
// để không phụ thuộc múi giờ giữa SQLite và PostgreSQL.

type User struct {
	ID           uint   `gorm:"primaryKey" json:"id"`
	Name         string `json:"name"`
	Email        string `gorm:"uniqueIndex" json:"email"`
	PasswordHash string `json:"-"`
	AvatarColor  string `json:"avatarColor"`
	IsAdmin      bool   `json:"isAdmin"`
}

type HealthProfile struct {
	UserID        uint      `gorm:"primaryKey" json:"-"`
	HeightCm      float64   `json:"heightCm"`
	WeightKg      float64   `json:"weightKg"`
	Age           int       `json:"age"`
	Sex           string    `json:"sex"`
	ActivityLevel int       `json:"activityLevel"`
	Goal          string    `json:"goal"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

type Room struct {
	ID         uint   `gorm:"primaryKey" json:"id"`
	Name       string `json:"name"`
	InviteCode string `gorm:"uniqueIndex" json:"inviteCode"`
}

type RoomMember struct {
	RoomID   uint      `gorm:"primaryKey" json:"roomId"`
	UserID   uint      `gorm:"primaryKey" json:"userId"`
	JoinedAt time.Time `json:"joinedAt"`
}

type FoodCatalog struct {
	ID          uint   `gorm:"primaryKey" json:"id"`
	Name        string `gorm:"uniqueIndex" json:"name"`
	Aliases     string `json:"aliases"`
	Barcode     string `json:"barcode"`
	DefaultDays int    `json:"defaultDays"`
	Compartment string `json:"compartment"` // fridge | freezer | dry
	Unit        string `json:"unit"`
	Icon        string `json:"icon"`
}

type FridgeItem struct {
	ID          uint    `gorm:"primaryKey" json:"id"`
	RoomID      uint    `gorm:"index" json:"roomId"`
	CatalogID   *uint   `json:"catalogId"`
	Name        string  `json:"name"`
	Quantity    float64 `json:"quantity"`
	Unit        string  `json:"unit"`
	Compartment string  `json:"compartment"`
	BoughtOn    string  `json:"boughtOn"`
	ExpiresOn   string  `json:"expiresOn"`
	OwnerID     *uint   `json:"ownerId"` // nil = đồ chung
	Status      string  `json:"status"`  // active | used_up | discarded
	StatusOn    string  `json:"statusOn"`
	Price       int64   `json:"price"`
	Icon        string  `json:"icon"`
}

type Recipe struct {
	ID                uint               `gorm:"primaryKey" json:"id"`
	Name              string             `json:"name"`
	ImageURL          string             `json:"imageUrl"`
	Icon              string             `json:"icon"`
	Minutes           int                `json:"minutes"`
	CostPerServing    int64              `json:"costPerServing"`
	KcalPerServing    int                `json:"kcalPerServing"`
	Meals             string             `json:"meals"` // "breakfast,lunch,dinner"
	Steps             string             `json:"steps"` // các bước, ngăn bởi dòng mới
	Status            string             `json:"status"` // approved | pending | needs_fix
	Source            string             `json:"source"`
	PortionLabel      string             `json:"portionLabel"`
	PortionPerServing float64            `json:"portionPerServing"`
	Ingredients       []RecipeIngredient `gorm:"foreignKey:RecipeID" json:"ingredients"`
}

type RecipeIngredient struct {
	ID        uint        `gorm:"primaryKey" json:"id"`
	RecipeID  uint        `gorm:"index" json:"recipeId"`
	CatalogID uint        `json:"catalogId"`
	Catalog   FoodCatalog `gorm:"foreignKey:CatalogID" json:"catalog"`
	Amount    float64     `json:"amount"`
	Unit      string      `json:"unit"`
	Required  bool        `json:"required"`
	IsMain    bool        `json:"isMain"`
}

type Expense struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	RoomID      uint           `gorm:"index" json:"roomId"`
	PayerID     uint           `json:"payerId"`
	Description string         `json:"description"`
	Amount      int64          `json:"amount"`
	Source      string         `json:"source"` // manual | receipt | order
	ReceiptURL  string         `json:"receiptUrl"`
	CreatedAt   time.Time      `json:"createdAt"`
	Shares      []ExpenseShare `gorm:"foreignKey:ExpenseID" json:"shares"`
}

type ExpenseShare struct {
	ID        uint  `gorm:"primaryKey" json:"-"`
	ExpenseID uint  `gorm:"index" json:"-"`
	UserID    uint  `json:"userId"`
	Amount    int64 `json:"amount"`
}

type Settlement struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	RoomID    uint      `gorm:"index" json:"roomId"`
	FromUser  uint      `json:"fromUser"`
	ToUser    uint      `json:"toUser"`
	Amount    int64     `json:"amount"`
	CreatedAt time.Time `json:"createdAt"`
}

type ShoppingItem struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	RoomID    uint      `gorm:"index" json:"roomId"`
	Name      string    `json:"name"`
	Quantity  string    `json:"quantity"`
	Source    string    `json:"source"`
	AddedBy   uint      `json:"addedBy"`
	Bought    bool      `json:"bought"`
	CreatedAt time.Time `json:"createdAt"`
}

type SuggestionUsage struct {
	UserID  uint   `gorm:"primaryKey"`
	Date    string `gorm:"primaryKey"`
	Count   int
	LastKey string
	Variant int
}

func AllModels() []any {
	return []any{&User{}, &HealthProfile{}, &Room{}, &RoomMember{}, &FoodCatalog{}, &FridgeItem{},
		&Recipe{}, &RecipeIngredient{}, &Expense{}, &ExpenseShare{}, &Settlement{}, &ShoppingItem{}, &SuggestionUsage{}}
}
