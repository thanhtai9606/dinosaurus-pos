-- name: UpsertStockLot :one
INSERT INTO stock_lots (tenant_id, warehouse_id, product_id, expiry_date, quantity_on_hand, stock_receipt_item_id)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (tenant_id, warehouse_id, product_id, expiry_date)
DO UPDATE SET
    quantity_on_hand = stock_lots.quantity_on_hand + EXCLUDED.quantity_on_hand,
    stock_receipt_item_id = COALESCE(EXCLUDED.stock_receipt_item_id, stock_lots.stock_receipt_item_id),
    updated_at = NOW()
RETURNING *;

-- name: ListExpiringStockLots :many
SELECT
    sl.id,
    sl.warehouse_id,
    sl.product_id,
    sl.expiry_date,
    sl.quantity_on_hand,
    p.name AS product_name,
    p.sku AS product_sku,
    p.barcode AS product_barcode,
    w.name AS warehouse_name,
    (sl.expiry_date - CURRENT_DATE)::int AS days_until_expiry
FROM stock_lots sl
JOIN products p ON p.id = sl.product_id AND p.deleted_at IS NULL
JOIN warehouses w ON w.id = sl.warehouse_id
WHERE sl.quantity_on_hand > 0
  AND sl.expiry_date <= (CURRENT_DATE + $1::int)
ORDER BY sl.expiry_date ASC, p.name ASC
LIMIT $2;