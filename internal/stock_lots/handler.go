package stock_lots

import (
	"strconv"

	"dinosaurus-pos/internal/common"
	lots_repo "dinosaurus-pos/internal/stock_lots/repository"
	"dinosaurus-pos/pkg/logger"

	"github.com/gofiber/fiber/v3"
)

type Handler struct {
	repo lots_repo.Querier
	log  logger.ILogger
}

func NewHandler(repo lots_repo.Querier, log logger.ILogger) *Handler {
	return &Handler{repo: repo, log: log}
}

type ExpiringLotResponse struct {
	ID              string  `json:"id"`
	WarehouseID     string  `json:"warehouse_id"`
	WarehouseName   string  `json:"warehouse_name"`
	ProductID       string  `json:"product_id"`
	ProductName     string  `json:"product_name"`
	ProductSku      *string `json:"product_sku,omitempty"`
	ProductBarcode  *string `json:"product_barcode,omitempty"`
	ExpiryDate      string  `json:"expiry_date"`
	QuantityOnHand  int32   `json:"quantity_on_hand"`
	DaysUntilExpiry int32   `json:"days_until_expiry"`
}

// ListExpiringHandler lists stock lots expiring within N days (default 30).
func (h *Handler) ListExpiringHandler(c fiber.Ctx) error {
	days := int32(30)
	if raw := c.Query("days"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 && n <= 365 {
			days = int32(n)
		}
	}
	limit := int32(100)
	rows, err := h.repo.ListExpiringStockLots(c.RequestCtx(), lots_repo.ListExpiringStockLotsParams{
		Column1: days,
		Limit:   limit,
	})
	if err != nil {
		h.log.Errorf("ListExpiringStockLots", "error", err)
		return c.Status(fiber.StatusInternalServerError).JSON(common.ErrorResponse{Message: "Failed to load expiring stock"})
	}
	out := make([]ExpiringLotResponse, 0, len(rows))
	for _, r := range rows {
		exp := ""
		if r.ExpiryDate.Valid {
			exp = r.ExpiryDate.Time.Format("2006-01-02")
		}
		out = append(out, ExpiringLotResponse{
			ID:              r.ID.String(),
			WarehouseID:     r.WarehouseID.String(),
			WarehouseName:   r.WarehouseName,
			ProductID:       r.ProductID.String(),
			ProductName:     r.ProductName,
			ProductSku:      r.ProductSku,
			ProductBarcode:  r.ProductBarcode,
			ExpiryDate:      exp,
			QuantityOnHand:  r.QuantityOnHand,
			DaysUntilExpiry: r.DaysUntilExpiry,
		})
	}
	return c.JSON(common.SuccessResponse{Message: "OK", Data: out})
}