-- name: CountPurchaseOrdersOnDate :one
SELECT COUNT(*)::int FROM purchase_orders
WHERE created_at::date = $1::date;

-- name: CreatePurchaseOrder :one
INSERT INTO purchase_orders (po_no, supplier_id, warehouse_id, status, expected_at, note, created_by)
VALUES ($1, $2, $3, 'draft', $4, $5, $6)
RETURNING *;

-- name: GetPurchaseOrderByID :one
SELECT po.*, s.name AS supplier_name
FROM purchase_orders po
LEFT JOIN suppliers s ON s.id = po.supplier_id AND s.deleted_at IS NULL
WHERE po.id = $1;

-- name: ListPurchaseOrders :many
SELECT po.*, s.name AS supplier_name
FROM purchase_orders po
LEFT JOIN suppliers s ON s.id = po.supplier_id AND s.deleted_at IS NULL
WHERE (sqlc.narg(status)::purchase_order_status IS NULL OR po.status = sqlc.narg(status))
  AND (sqlc.narg(supplier_id)::uuid IS NULL OR po.supplier_id = sqlc.narg(supplier_id))
ORDER BY po.created_at DESC
LIMIT $1 OFFSET $2;

-- name: CountPurchaseOrders :one
SELECT COUNT(*) FROM purchase_orders po
WHERE (sqlc.narg(status)::purchase_order_status IS NULL OR po.status = sqlc.narg(status))
  AND (sqlc.narg(supplier_id)::uuid IS NULL OR po.supplier_id = sqlc.narg(supplier_id));

-- name: UpdatePurchaseOrderDraft :one
UPDATE purchase_orders
SET supplier_id = $2,
    warehouse_id = $3,
    expected_at = $4,
    note = $5,
    updated_at = NOW()
WHERE id = $1 AND status = 'draft'
RETURNING *;

-- name: SetPurchaseOrderStatus :one
UPDATE purchase_orders
SET status = $2, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: DeletePurchaseOrder :exec
DELETE FROM purchase_orders WHERE id = $1 AND status IN ('draft', 'cancelled');

-- name: DeletePurchaseOrderItems :exec
DELETE FROM purchase_order_items WHERE purchase_order_id = $1;

-- name: InsertPurchaseOrderItem :one
INSERT INTO purchase_order_items (
    purchase_order_id, product_id, product_unit_id, sale_unit_name, factor_to_base,
    quantity_ordered, quantity_received, unit_cost
)
VALUES ($1, $2, $3, $4, $5, $6, 0, $7)
RETURNING *;

-- name: ListPurchaseOrderItems :many
SELECT i.*, p.name AS product_name, p.sku AS product_sku, p.barcode AS product_barcode
FROM purchase_order_items i
JOIN products p ON p.id = i.product_id AND p.deleted_at IS NULL
WHERE i.purchase_order_id = $1
ORDER BY i.created_at ASC;

-- name: AddPurchaseOrderItemReceived :exec
UPDATE purchase_order_items
SET quantity_received = quantity_received + $2
WHERE id = $1 AND quantity_received + $2 <= quantity_ordered;

-- name: GetPurchaseOrderItemForProduct :one
SELECT * FROM purchase_order_items
WHERE purchase_order_id = $1 AND product_id = $2
LIMIT 1;

-- name: RefreshPurchaseOrderStatus :exec
UPDATE purchase_orders po
SET status = CASE
    WHEN po.status = 'cancelled' THEN po.status
    WHEN EXISTS (
        SELECT 1 FROM purchase_order_items i
        WHERE i.purchase_order_id = po.id AND i.quantity_received < i.quantity_ordered
    ) AND EXISTS (
        SELECT 1 FROM purchase_order_items i
        WHERE i.purchase_order_id = po.id AND i.quantity_received > 0
    ) THEN 'confirmed'::purchase_order_status
    WHEN NOT EXISTS (
        SELECT 1 FROM purchase_order_items i
        WHERE i.purchase_order_id = po.id AND i.quantity_received < i.quantity_ordered
    ) THEN 'closed'::purchase_order_status
    ELSE po.status
END,
updated_at = NOW()
WHERE po.id = $1;