package purchase_orders

import (
	"context"
	"errors"
	"fmt"
	"time"

	"dinosaurus-pos/internal/common"
	"dinosaurus-pos/internal/common/pagination"
	"dinosaurus-pos/internal/common/store"
	"dinosaurus-pos/internal/doc_no"
	"dinosaurus-pos/internal/products"
	products_repo "dinosaurus-pos/internal/products/repository"
	po_repo "dinosaurus-pos/internal/purchase_orders/repository"
	"dinosaurus-pos/internal/stock_receipts"
	"dinosaurus-pos/internal/tenant"
	wh_repo "dinosaurus-pos/internal/warehouse/repository"
	"dinosaurus-pos/pkg/logger"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

type StockReceiptCreator interface {
	Create(ctx context.Context, req stock_receipts.CreateStockReceiptRequest) (*stock_receipts.StockReceiptResponse, error)
}

type Service struct {
	repo      po_repo.Querier
	store     store.Store
	receipts  StockReceiptCreator
	log       logger.ILogger
}

func NewService(repo po_repo.Querier, st store.Store, receipts StockReceiptCreator, log logger.ILogger) *Service {
	return &Service{repo: repo, store: st, receipts: receipts, log: log}
}

func (s *Service) Create(ctx context.Context, req CreatePurchaseOrderRequest) (*PurchaseOrderResponse, error) {
	var po po_repo.PurchaseOrder
	err := s.store.ExecTx(ctx, func(tx pgx.Tx) error {
		qtx := po_repo.New(tx)
		poNo, err := nextPONo(ctx, qtx)
		if err != nil {
			return err
		}
		whID, err := resolveWarehouseID(ctx, wh_repo.New(tx), req.WarehouseID)
		if err != nil {
			return err
		}
		supplierID := pgtype.UUID{}
		if req.SupplierID != nil {
			supplierID = pgtype.UUID{Bytes: *req.SupplierID, Valid: true}
		}
		var expected pgtype.Timestamptz
		if req.ExpectedAt != nil {
			expected = pgtype.Timestamptz{Time: *req.ExpectedAt, Valid: true}
		}
		createdBy := actorUUID(ctx)
		po, err = qtx.CreatePurchaseOrder(ctx, po_repo.CreatePurchaseOrderParams{
			PoNo:        poNo,
			SupplierID:  supplierID,
			WarehouseID: pgtype.UUID{Bytes: whID, Valid: true},
			ExpectedAt:  expected,
			Note:        req.Note,
			CreatedBy:   createdBy,
		})
		if err != nil {
			return err
		}
		return insertPOItems(ctx, qtx, products_repo.New(tx), po.ID, req.Items)
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, po.ID)
}

func (s *Service) Get(ctx context.Context, id uuid.UUID) (*PurchaseOrderResponse, error) {
	row, err := s.repo.GetPurchaseOrderByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	items, err := s.repo.ListPurchaseOrderItems(ctx, id)
	if err != nil {
		return nil, err
	}
	return mapPOResponse(row, items), nil
}

func (s *Service) List(ctx context.Context, req ListPurchaseOrdersRequest) (*PagedPurchaseOrdersResponse, error) {
	req.SetDefaults()
	offset := (req.Page - 1) * req.Limit
	var status *po_repo.PurchaseOrderStatus
	if req.Status != nil {
		st := po_repo.PurchaseOrderStatus(*req.Status)
		status = &st
	}
	supplierID := pgtype.UUID{}
	if req.SupplierID != nil {
		supplierID = pgtype.UUID{Bytes: *req.SupplierID, Valid: true}
	}
	total, err := s.repo.CountPurchaseOrders(ctx, po_repo.CountPurchaseOrdersParams{
		Status:     status,
		SupplierID: supplierID,
	})
	if err != nil {
		return nil, err
	}
	rows, err := s.repo.ListPurchaseOrders(ctx, po_repo.ListPurchaseOrdersParams{
		Limit:      int32(req.Limit),
		Offset:     int32(offset),
		Status:     status,
		SupplierID: supplierID,
	})
	if err != nil {
		return nil, err
	}
	list := make([]PurchaseOrderListItem, 0, len(rows))
	for _, r := range rows {
		list = append(list, mapPOListItem(r))
	}
	return &PagedPurchaseOrdersResponse{
		Orders:     list,
		Pagination: pagination.BuildPagination(req.Page, int(total), req.Limit),
	}, nil
}

func (s *Service) UpdateDraft(ctx context.Context, id uuid.UUID, req UpdatePurchaseOrderRequest) (*PurchaseOrderResponse, error) {
	err := s.store.ExecTx(ctx, func(tx pgx.Tx) error {
		qtx := po_repo.New(tx)
		po, err := qtx.GetPurchaseOrderByID(ctx, id)
		if err != nil {
			return err
		}
		if po.Status != po_repo.PurchaseOrderStatusDraft {
			return common.ErrInvalidState
		}
		whID, err := resolveWarehouseID(ctx, wh_repo.New(tx), nil)
		if err != nil {
			return err
		}
		if po.WarehouseID.Valid {
			whID = po.WarehouseID.Bytes
		}
		supplierID := po.SupplierID
		if req.SupplierID != nil {
			supplierID = pgtype.UUID{Bytes: *req.SupplierID, Valid: true}
		}
		var expected pgtype.Timestamptz
		if req.ExpectedAt != nil {
			expected = pgtype.Timestamptz{Time: *req.ExpectedAt, Valid: true}
		}
		if _, err := qtx.UpdatePurchaseOrderDraft(ctx, po_repo.UpdatePurchaseOrderDraftParams{
			ID:          id,
			SupplierID:  supplierID,
			WarehouseID: pgtype.UUID{Bytes: whID, Valid: true},
			ExpectedAt:  expected,
			Note:        req.Note,
		}); err != nil {
			return err
		}
		if err := qtx.DeletePurchaseOrderItems(ctx, id); err != nil {
			return err
		}
		return insertPOItems(ctx, qtx, products_repo.New(tx), id, req.Items)
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	return s.Get(ctx, id)
}

func (s *Service) Confirm(ctx context.Context, id uuid.UUID) (*PurchaseOrderResponse, error) {
	po, err := s.repo.GetPurchaseOrderByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	if po.Status != po_repo.PurchaseOrderStatusDraft {
		return nil, common.ErrInvalidState
	}
	_, err = s.repo.SetPurchaseOrderStatus(ctx, po_repo.SetPurchaseOrderStatusParams{
		ID:     id,
		Status: po_repo.PurchaseOrderStatusConfirmed,
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, id)
}

func (s *Service) Cancel(ctx context.Context, id uuid.UUID) (*PurchaseOrderResponse, error) {
	po, err := s.repo.GetPurchaseOrderByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	if po.Status == po_repo.PurchaseOrderStatusClosed || po.Status == po_repo.PurchaseOrderStatusCancelled {
		return nil, common.ErrInvalidState
	}
	_, err = s.repo.SetPurchaseOrderStatus(ctx, po_repo.SetPurchaseOrderStatusParams{
		ID:     id,
		Status: po_repo.PurchaseOrderStatusCancelled,
	})
	if err != nil {
		return nil, err
	}
	return s.Get(ctx, id)
}

func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	po, err := s.repo.GetPurchaseOrderByID(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return common.ErrNotFound
		}
		return err
	}
	if po.Status != po_repo.PurchaseOrderStatusDraft && po.Status != po_repo.PurchaseOrderStatusCancelled {
		return common.ErrInvalidState
	}
	return s.repo.DeletePurchaseOrder(ctx, id)
}

func (s *Service) CreateReceiptFromPO(ctx context.Context, id uuid.UUID) (*CreateReceiptFromPOResponse, error) {
	po, err := s.Get(ctx, id)
	if err != nil {
		return nil, err
	}
	if po.Status != string(po_repo.PurchaseOrderStatusConfirmed) {
		if po.Status == string(po_repo.PurchaseOrderStatusDraft) {
			return nil, fmt.Errorf("%w: confirm PO before receiving", common.ErrInvalidState)
		}
		return nil, common.ErrInvalidState
	}
	var items []stock_receipts.ReceiptItemInput
	for _, line := range po.Items {
		remain := line.QuantityRemaining
		if remain <= 0 {
			continue
		}
		items = append(items, stock_receipts.ReceiptItemInput{
			ProductID: line.ProductID,
			ProductUnitID: line.ProductUnitID,
			Quantity:  remain,
			UnitCost:  line.UnitCost,
		})
	}
	if len(items) == 0 {
		return nil, fmt.Errorf("%w: no remaining quantity to receive", common.ErrInvalidInput)
	}
	receipt, err := s.receipts.Create(ctx, stock_receipts.CreateStockReceiptRequest{
		WarehouseID:     po.WarehouseID,
		SupplierID:      po.SupplierID,
		Note:            po.Note,
		PurchaseOrderID: &id,
		Items:           items,
	})
	if err != nil {
		return nil, err
	}
	return &CreateReceiptFromPOResponse{StockReceiptID: receipt.ID}, nil
}

func nextPONo(ctx context.Context, q *po_repo.Queries) (string, error) {
	now := time.Now()
	d := pgtype.Date{Time: now, Valid: true}
	count, err := q.CountPurchaseOrdersOnDate(ctx, d)
	if err != nil {
		return "", err
	}
	return doc_no.PurchaseOrderNo(now, count+1), nil
}

func insertPOItems(ctx context.Context, q *po_repo.Queries, qPrd *products_repo.Queries, poID uuid.UUID, items []POItemInput) error {
	for _, it := range items {
		productRow, err := qPrd.GetProductByID(ctx, it.ProductID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				return fmt.Errorf("%w: product not found", common.ErrInvalidInput)
			}
			return err
		}
		product := products_repo.Product{
			ID: productRow.ID, Name: productRow.Name, Price: productRow.Price,
			Unit: productRow.Unit, Barcode: productRow.Barcode, Sku: productRow.Sku,
		}
		var saleUnit products_repo.ProductUnit
		usedExplicit := false
		if it.ProductUnitID != nil {
			saleUnit, err = qPrd.GetProductUnit(ctx, *it.ProductUnitID)
			if err == nil {
				usedExplicit = true
			} else if !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
		}
		if !usedExplicit {
			if err := products.EnsureBaseProductUnit(ctx, qPrd, product); err != nil {
				return err
			}
			saleUnit, err = qPrd.GetBaseProductUnit(ctx, it.ProductID)
			if err != nil {
				return fmt.Errorf("%w: sale unit not configured", common.ErrInvalidInput)
			}
		}
		factor := products.FloatFromNumeric(saleUnit.FactorToBase)
		var factorNum pgtype.Numeric
		_ = factorNum.Scan(fmt.Sprintf("%v", factor))
		var unitID pgtype.UUID
		if saleUnit.ID != uuid.Nil {
			unitID = pgtype.UUID{Bytes: saleUnit.ID, Valid: true}
		}
		unitName := saleUnit.Name
		var cost pgtype.Numeric
		_ = cost.Scan(fmt.Sprintf("%f", it.UnitCost))
		_, err = q.InsertPurchaseOrderItem(ctx, po_repo.InsertPurchaseOrderItemParams{
			PurchaseOrderID:  poID,
			ProductID:        it.ProductID,
			ProductUnitID:    unitID,
			SaleUnitName:     &unitName,
			FactorToBase:     factorNum,
			QuantityOrdered:  it.Quantity,
			UnitCost:         cost,
		})
		if err != nil {
			return err
		}
	}
	return nil
}

func resolveWarehouseID(ctx context.Context, wh *wh_repo.Queries, explicit *uuid.UUID) (uuid.UUID, error) {
	if explicit != nil {
		return *explicit, nil
	}
	tid, ok := tenant.IDFromContext(ctx)
	if !ok {
		return uuid.Nil, common.ErrUnauthorized
	}
	dw, err := wh.GetDefaultWarehouse(ctx, tid)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			if _, seedErr := wh.SeedDefaultWarehouse(ctx, tid); seedErr != nil {
				return uuid.Nil, seedErr
			}
			dw, err = wh.GetDefaultWarehouse(ctx, tid)
		}
		if err != nil {
			return uuid.Nil, fmt.Errorf("%w: no default warehouse", common.ErrInvalidInput)
		}
	}
	return dw.ID, nil
}

func actorUUID(ctx context.Context) pgtype.UUID {
	if actorID, ok := ctx.Value(common.UserIDKey).(uuid.UUID); ok {
		return pgtype.UUID{Bytes: actorID, Valid: true}
	}
	return pgtype.UUID{}
}

func mapPOResponse(row po_repo.GetPurchaseOrderByIDRow, items []po_repo.ListPurchaseOrderItemsRow) *PurchaseOrderResponse {
	resp := &PurchaseOrderResponse{
		ID:        row.ID,
		PoNo:      row.PoNo,
		Status:    string(row.Status),
		Note:      row.Note,
		CreatedAt: row.CreatedAt.Time,
		UpdatedAt: row.UpdatedAt.Time,
	}
	if row.SupplierID.Valid {
		sid := uuid.UUID(row.SupplierID.Bytes)
		resp.SupplierID = &sid
	}
	if row.SupplierName != nil {
		resp.SupplierName = row.SupplierName
	}
	if row.WarehouseID.Valid {
		wid := uuid.UUID(row.WarehouseID.Bytes)
		resp.WarehouseID = &wid
	}
	if row.ExpectedAt.Valid {
		t := row.ExpectedAt.Time
		resp.ExpectedAt = &t
	}
	for _, it := range items {
		var uid *uuid.UUID
		if it.ProductUnitID.Valid {
			u := uuid.UUID(it.ProductUnitID.Bytes)
			uid = &u
		}
		resp.Items = append(resp.Items, POItemResponse{
			ID:                it.ID,
			ProductID:         it.ProductID,
			ProductName:       it.ProductName,
			ProductSku:        it.ProductSku,
			ProductBarcode:    it.ProductBarcode,
			ProductUnitID:     uid,
			SaleUnitName:      it.SaleUnitName,
			FactorToBase:      products.FloatFromNumeric(it.FactorToBase),
			QuantityOrdered:   it.QuantityOrdered,
			QuantityReceived:  it.QuantityReceived,
			QuantityRemaining: it.QuantityOrdered - it.QuantityReceived,
			UnitCost:          numericToFloat(it.UnitCost),
		})
	}
	return resp
}

func mapPOListItem(r po_repo.ListPurchaseOrdersRow) PurchaseOrderListItem {
	item := PurchaseOrderListItem{
		ID:           r.ID,
		PoNo:         r.PoNo,
		Status:       string(r.Status),
		SupplierName: r.SupplierName,
		CreatedAt:    r.CreatedAt.Time,
	}
	if r.SupplierID.Valid {
		sid := uuid.UUID(r.SupplierID.Bytes)
		item.SupplierID = &sid
	}
	if r.ExpectedAt.Valid {
		t := r.ExpectedAt.Time
		item.ExpectedAt = &t
	}
	return item
}

func numericToFloat(n pgtype.Numeric) float64 {
	if !n.Valid {
		return 0
	}
	f, _ := n.Float64Value()
	return f.Float64
}