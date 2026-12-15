-- Purchase orders (NCC) + stock lots (HSD tracking)

CREATE TYPE purchase_order_status AS ENUM ('draft', 'confirmed', 'closed', 'cancelled');

CREATE TABLE purchase_orders (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id     UUID NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    po_no         VARCHAR(32) NOT NULL,
    supplier_id   UUID REFERENCES suppliers (id) ON DELETE SET NULL,
    warehouse_id  UUID REFERENCES warehouses (id) ON DELETE RESTRICT,
    status        purchase_order_status NOT NULL DEFAULT 'draft',
    expected_at   TIMESTAMPTZ,
    note          TEXT,
    created_by    UUID REFERENCES users (id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT purchase_orders_tenant_po_no UNIQUE (tenant_id, po_no)
);

CREATE INDEX idx_purchase_orders_tenant_status ON purchase_orders (tenant_id, status);
CREATE INDEX idx_purchase_orders_supplier ON purchase_orders (supplier_id);

CREATE TABLE purchase_order_items (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id   UUID NOT NULL REFERENCES purchase_orders (id) ON DELETE CASCADE,
    product_id          UUID NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
    product_unit_id     UUID REFERENCES product_units (id) ON DELETE SET NULL,
    sale_unit_name      VARCHAR(50),
    factor_to_base      NUMERIC(12, 4) NOT NULL DEFAULT 1,
    quantity_ordered    INTEGER NOT NULL CHECK (quantity_ordered > 0),
    quantity_received   INTEGER NOT NULL DEFAULT 0 CHECK (quantity_received >= 0),
    unit_cost           NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT po_items_received_lte_ordered CHECK (quantity_received <= quantity_ordered)
);

CREATE INDEX idx_purchase_order_items_po ON purchase_order_items (purchase_order_id);

ALTER TABLE stock_receipts
    ADD COLUMN IF NOT EXISTS purchase_order_id UUID REFERENCES purchase_orders (id) ON DELETE SET NULL;

CREATE INDEX idx_stock_receipts_purchase_order ON stock_receipts (purchase_order_id);

ALTER TABLE stock_receipt_items
    ADD COLUMN IF NOT EXISTS expiry_date DATE;

CREATE TABLE stock_lots (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
    warehouse_id            UUID NOT NULL REFERENCES warehouses (id) ON DELETE RESTRICT,
    product_id              UUID NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
    expiry_date             DATE NOT NULL,
    quantity_on_hand        INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
    stock_receipt_item_id   UUID REFERENCES stock_receipt_items (id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT stock_lots_unique_batch UNIQUE (tenant_id, warehouse_id, product_id, expiry_date)
);

CREATE INDEX idx_stock_lots_expiry ON stock_lots (tenant_id, expiry_date);

CREATE TRIGGER trg_purchase_orders_set_tenant
    BEFORE INSERT ON purchase_orders
    FOR EACH ROW EXECUTE FUNCTION app_set_tenant_id();

CREATE TRIGGER trg_stock_lots_set_tenant
    BEFORE INSERT ON stock_lots
    FOR EACH ROW EXECUTE FUNCTION app_set_tenant_id();

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders FORCE ROW LEVEL SECURITY;
CREATE POLICY purchase_orders_tenant ON purchase_orders FOR ALL
    USING (app_tenant_match(tenant_id)) WITH CHECK (app_tenant_match(tenant_id));

CREATE POLICY purchase_order_items_tenant ON purchase_order_items FOR ALL
    USING (EXISTS (
        SELECT 1 FROM purchase_orders po
        WHERE po.id = purchase_order_items.purchase_order_id AND app_tenant_match(po.tenant_id)
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM purchase_orders po
        WHERE po.id = purchase_order_items.purchase_order_id AND app_tenant_match(po.tenant_id)
    ));
ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_order_items FORCE ROW LEVEL SECURITY;

ALTER TABLE stock_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_lots FORCE ROW LEVEL SECURITY;
CREATE POLICY stock_lots_tenant ON stock_lots FOR ALL
    USING (app_tenant_match(tenant_id)) WITH CHECK (app_tenant_match(tenant_id));