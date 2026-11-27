package api

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/anthropics/anthropic-sdk-go/v2"
	"github.com/anthropics/anthropic-sdk-go/v2/option"
)

type visionLine struct {
	Name     string  `json:"name"`
	Quantity float64 `json:"quantity"`
	Unit     string  `json:"unit"`
	Price    int64   `json:"price"`
}

const receiptPrompt = `Đây là ảnh hóa đơn đi chợ ở Việt Nam. Hãy liệt kê từng mặt hàng thực phẩm trên hóa đơn.
Chỉ trả về một mảng JSON, không kèm giải thích, mỗi phần tử có dạng:
{"name": "tên món tiếng Việt ngắn gọn", "quantity": số lượng (số), "unit": "g" | "ml" | "quả" | "hộp" | "gói" | "bó" | "ổ" | ..., "price": giá bằng đồng (số nguyên)}
Quy đổi kg sang g và lít sang ml. Nếu ảnh không phải hóa đơn, trả về [].`

// recognizeReceipt gọi Claude đọc ảnh hóa đơn (chỉ khi có VISION_API_KEY).
// Lỗi bất kỳ sẽ khiến handler dùng kết quả mẫu cố định.
func recognizeReceipt(ctx context.Context, apiKey string, img []byte, contentType string) ([]visionLine, error) {
	media := anthropic.BetaBase64ImageSourceMediaType(contentType)
	switch contentType {
	case "image/jpeg", "image/png", "image/gif", "image/webp":
	default:
		return nil, errors.New("định dạng ảnh không hỗ trợ")
	}
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	client := anthropic.NewClient(option.WithAPIKey(apiKey))
	msg, err := client.Beta.Messages.New(ctx, anthropic.BetaMessageNewParams{
		Model:     "claude-opus-5-5",
		MaxTokens: 4000,
		// Nếu bị từ chối, server tự chuyển sang model dự phòng.
		Betas:     []anthropic.AnthropicBeta{anthropic.AnthropicBetaServerSideFallback2026_07_01},
		Fallbacks: anthropic.BetaFallbacksParamOfDefault(),
		OutputConfig: anthropic.BetaOutputConfigParam{
			Effort: anthropic.BetaOutputConfigEffortLow,
		},
		Messages: []anthropic.BetaMessageParam{
			anthropic.NewBetaUserMessage(
				anthropic.NewBetaImageBlock(anthropic.BetaBase64ImageSourceParam{
					Data:      base64.StdEncoding.EncodeToString(img),
					MediaType: media,
				}),
				anthropic.NewBetaTextBlock(receiptPrompt),
			),
		},
	})
	if err != nil {
		return nil, err
	}
	if msg.StopReason == anthropic.BetaStopReasonRefusal {
		return nil, errors.New("yêu cầu bị từ chối")
	}
	var text strings.Builder
	for _, block := range msg.Content {
		if t, ok := block.AsAny().(anthropic.BetaTextBlock); ok {
			text.WriteString(t.Text)
		}
	}
	raw := text.String()
	start, end := strings.Index(raw, "["), strings.LastIndex(raw, "]")
	if start < 0 || end <= start {
		return nil, errors.New("không đọc được kết quả")
	}
	var lines []visionLine
	if err := json.Unmarshal([]byte(raw[start:end+1]), &lines); err != nil {
		return nil, err
	}
	out := lines[:0]
	for _, l := range lines {
		if strings.TrimSpace(l.Name) != "" {
			out = append(out, l)
		}
	}
	return out, nil
}
