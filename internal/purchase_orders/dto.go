package purchase_orders

import (
	"dinosaurus-pos/internal/common/pagination"
	"time"

	"github.com/google/uuid"
)

type POItemInput struct {
	ProductID     uuid.UUID  `json:"product_id" validate:"required"`
	ProductUnitID *uuid.UUID `json:"product_unit_id,omitempty"`
	Quantity      int32      `json:"quantity" validate:"required,gt=0"`
	UnitCost      float64    `json:"unit_cost" validate:"gte=0"`
}

type CreatePurchaseOrderRequest struct {
	WarehouseID *uuid.UUID   `json:"warehouse_id" validate:"omitempty"`
	SupplierID  *uuid.UUID   `json:"supplier_id" validate:"omitempty"`
	ExpectedAt  *time.Time   `json:"expected_at" validate:"omitempty"`
	Note        *string      `json:"note" validate:"omitempty,max=500"`
	Items       []POItemInput `json:"items" validate:"required,min=1,dive"`
}

type UpdatePurchaseOrderRequest struct {
	SupplierID *uuid.UUID   `json:"supplier_id"`
	ExpectedAt *time.Time   `json:"expected_at"`
	Note       *string      `json:"note" validate:"omitempty,max=500"`
	Items      []POItemInput `json:"items" validate:"required,min=1,dive"`
}

type ListPurchaseOrdersRequest struct {
	pagination.PaginationRequest
	Status     *string    `query:"status" validate:"omitempty,oneof=draft confirmed closed cancelled"`
	SupplierID *uuid.UUID `query:"supplier_id"`
}

type POItemResponse struct {
	ID                uuid.UUID  `json:"id"`
	ProductID         uuid.UUID  `json:"product_id"`
	ProductName       string     `json:"product_name"`
	ProductSku        *string    `json:"product_sku,omitempty"`
	ProductBarcode    *string    `json:"product_barcode,omitempty"`
	ProductUnitID     *uuid.UUID `json:"product_unit_id,omitempty"`
	SaleUnitName      *string    `json:"sale_unit_name,omitempty"`
	FactorToBase      float64    `json:"factor_to_base,omitempty"`
	QuantityOrdered   int32      `json:"quantity_ordered"`
	QuantityReceived  int32      `json:"quantity_received"`
	QuantityRemaining int32      `json:"quantity_remaining"`
	UnitCost          float64    `json:"unit_cost"`
}

type PurchaseOrderResponse struct {
	ID           uuid.UUID        `json:"id"`
	PoNo         string           `json:"po_no"`
	WarehouseID  *uuid.UUID       `json:"warehouse_id,omitempty"`
	SupplierID   *uuid.UUID       `json:"supplier_id,omitempty"`
	SupplierName *string          `json:"supplier_name,omitempty"`
	Status       string           `json:"status"`
	ExpectedAt   *time.Time       `json:"expected_at,omitempty"`
	Note         *string          `json:"note,omitempty"`
	Items        []POItemResponse `json:"items,omitempty"`
	CreatedAt    time.Time        `json:"created_at"`
	UpdatedAt    time.Time        `json:"updated_at"`
}

type PurchaseOrderListItem struct {
	ID           uuid.UUID  `json:"id"`
	PoNo         string     `json:"po_no"`
	SupplierID   *uuid.UUID `json:"supplier_id,omitempty"`
	SupplierName *string    `json:"supplier_name,omitempty"`
	Status       string     `json:"status"`
	ExpectedAt   *time.Time `json:"expected_at,omitempty"`
	CreatedAt    time.Time  `json:"created_at"`
}

type PagedPurchaseOrdersResponse struct {
	Orders     []PurchaseOrderListItem `json:"orders"`
	Pagination pagination.Pagination   `json:"pagination"`
}

type CreateReceiptFromPOResponse struct {
	StockReceiptID uuid.UUID `json:"stock_receipt_id"`
}