DROP TABLE IF EXISTS stock_lots;
ALTER TABLE stock_receipt_items DROP COLUMN IF EXISTS expiry_date;
ALTER TABLE stock_receipts DROP COLUMN IF EXISTS purchase_order_id;
DROP TABLE IF EXISTS purchase_order_items;
DROP TABLE IF EXISTS purchase_orders;
DROP TYPE IF EXISTS purchase_order_status;