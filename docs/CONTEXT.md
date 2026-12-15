# Ngữ cảnh dự án (Dinosaurus POS)

Tài liệu này gom **quyết định sản phẩm, luồng nghiệp vụ và đường dẫn code** đã triển khai trên nhánh `master`, để không phải giải thích lại từ đầu mỗi phiên làm việc. Cập nhật file khi thêm module lớn.

## Repo & vận hành

| Mục | Giá trị |
|-----|---------|
| Module Go | `dinosaurus-pos` |
| API + SPA | Go Fiber phục vụ API và build `web/dist` (thường cổng **8080**) |
| DB | PostgreSQL 15, migrate trong `sqlc/migrations/` — `000001`–`000005` (multitenant, super admin, branding, `data_plane`). Reset sạch: `make db-reset` |
| Multi-tenant ops | `docs/MULTITENANT_OPS.md` — RLS audit, backup, `migrate-all-databases`, provision dedicated |
| FE | `web/` — React 19, TanStack Router (file routes), TanStack Query, **Zustand** (list/filter state, không sync URL), pnpm |
| i18n | `web/src/lib/locales/{vi,en,id}.json` — thêm key đủ 3 ngôn ngữ |
| RBAC FE | `web/src/lib/auth/rbacRules.ts` (map method + path → role) |
| RBAC BE | middleware role trên `server/routes.go` |

Remote hiện tại: GitLab `devops/dinosaurus-pos` (fork/tùy biến từ POS-kasir gốc; module Go: `dinosaurus-pos`).

### Mã nghiệp vụ (UUID vẫn là khóa chính)

| Thực thể | Cột DB | Format mới | Ghi chú |
|----------|--------|------------|---------|
| Đơn bán | `orders.order_no` | `SO-YYYYMMDD-####` | Tạo lúc `CreateOrder`; tìm `GET /orders?search=` |
| Khách | `customers.code` | `CUS-######` | Tìm trong list customers `search` |
| Sản phẩm | `products.code` | `P-######` | Khác SKU/barcode bán lẻ; tìm trong list products |
| Phiếu nhập | `stock_receipts.receipt_no` | `GR-YYYYMMDD-###` | Đã có từ trước |
| Đơn đặt NCC | `purchase_orders.po_no` | `PO-YYYYMMDD-###` | migration `000020` |
| NCC | `suppliers.code` | tùy nhập | Đã có từ trước |

Schema mã nghiệp vụ (`order_no`, `customers.code`, `products.code`) nằm trong baseline — không cần migration riêng sau khi reset.

### Catalog seed (đa mô hình demo)

- **Market pack** (`tenants.market_code`, ví dụ `vn`) ≠ **UI locale** (`vi`/`en`/`id`) ≠ **currency** (Settings → Finance). Gói demo theo thị trường; thêm nước mới = thư mục `pkg/database/seeder/catalog/{market}/` + verticals riêng.
- Registry: `pkg/database/seeder/catalog/` — `SeedDemoCatalog(market, business_vertical)`; VN verticals: `cafe`, `restaurant`, `retail_fmcg`, `electronics`, `fashion`, `multi`. Indonesia: stub (`catalog/id/`).
- **Super admin** tạo tenant: chọn thị trường + ngành + `seed_demo`; API `GET /tenants/onboarding-options?market=vn`.
- Seeder dev: `SeedProductionData` gọi `catalog.SeedDemoCatalog(..., vn, multi)` — ~22 SKU đủ vertical.
- Mỗi SP seed có `code` cố định (`P-000001`…), `sku` nội bộ, `unit` (ly/phần/chai/cái…); sau insert gọi `products.EnsureBaseProductUnit` (đơn vị bán cho POS).
- **Barcode:** chỉ gán cho bán lẻ/điện tử/một số fashion (EAN demo `893…`); F&B/cafe dùng `product_options` (size, topping…) — không bắt buộc barcode.
- **Áp dụng catalog mới:** `make db-reset` (hoặc DB trống + `make seed`). `SeedProductionData` **bỏ qua** khi đã có >100 đơn — cần reset để thay catalog cũ. Sau reset, bật `MEILI_AUTO_REINDEX=true` nếu cần search lại.

---

## Multi-tenant (MVP)

- Bảng `tenants`, `tenant_users`; cột `tenant_id` trên dữ liệu nghiệp vụ; **RLS** theo `app.tenant_id` (set qua `pkg/database/tenant_db.go` / `NewRoutedTenantDB` + `store.ExecTx`).
- Tier **shared** (mặc định) hoặc **dedicated** (`tenants.data_plane`, `database_dsn_key` → env `TENANT_DSN_*`; routing `pkg/database/pool_router.go`).
- **Đăng nhập:** bắt buộc `tenant_code` + email + password. Vai trò JWT = `super_admin` hoặc `COALESCE(tenant_users.role, users.role)` trong tenant đó.
- **super_admin:** chỉ menu **Nền tảng**; quản lý user **theo từng tenant** — tab « Người dùng » trong dialog sửa cửa hàng (`GET/POST/PUT/DELETE /api/v1/tenants/:id/members`). Home `/platform/overview`. Demo: `superadmin@example.com` / `1q2w3E*`, tenant `default`.
- **admin tenant:** chỉ user thuộc tenant (JWT); tạo/sửa user trong tenant hiện tại (`POST /users` gán `tenant_users`).
- `POST /auth/switch-tenant` (API còn, FE không switch — user làm việc trên tenant đã chọn lúc login).
- Tenant mặc định: UUID `00000000-0000-0000-0000-000000000001`, code `default` — seed + backfill migration.
- FE chrome: `DashboardTopBar` — welcome + ca + theme + profile; ngôn ngữ trong Settings → Preferences.
- **Redis:** `tenant:lookup:v1:{code}` (login lookup, TTL 15m / miss 2m); `platform:overview:v1` (~45s); **`products:list:v1:*` / `products:search:v1:*`** (list + search GET, TTL ~30–45s, bump version khi CRUD SP); báo cáo & shift như cũ.
- **Meilisearch:** field `tenant_id` filterable; search sản phẩm theo tenant JWT; auto-reindex mọi tenant active khi `MEILI_AUTO_REINDEX=true`.

### FE list & DataGrid (chuẩn)

- Route chỉ path; pagination/filter trong Zustand (`stores/create-list-store.ts`, `LIST_SCOPES`).
- Dữ liệu: TanStack Query + REST; debounce search + `useResetPageOnChange`.
- Bảng: `DataGrid` **server-side** pagination khi có API `pagination`; client filter/sort chỉ cho tập nhỏ.
- Chi tiết: `.cursor/rules/web-list-state-zustand.mdc`, `web-data-grid.mdc`.

---

## Phiếu nhập kho (stock receipts)

### UX đã chốt

| Hành động | UI |
|-----------|-----|
| Danh sách | `web/src/routes/_dashboard.stock-receipts.tsx` — lọc, chọn nhiều, in barcode, Excel, xóa (nếu được phép) |
| **Tạo mới** | **Trang full** `/stock-receipts/new` — layout giống retail POS: quét/tìm SP, bảng dòng, panel thanh toán bên phải |
| **Sửa / xem** | **Modal** `StockReceiptEditorDialog` — click một dòng trên list; rộng (~max-w-7xl) |

Draft dòng: `useStockReceiptDraft`, lookup chung `web/src/lib/retail-pos/lookupProduct.ts`.

### Thanh toán khi nhập (NCC)

**Nguồn chuẩn (mới):** cột DB trên `stock_receipts` (baseline):

- `payment_mode`: `cash` \| `credit` (mặc định `cash`)
- `amount_paid`: số tiền đã trả NCC lúc hoàn tất (≤ tổng phiếu)

**Thanh toán:** chỉ cột DB `payment_mode`, `amount_paid` (không nhúng JSON vào `note`).

**FE gửi API:** create/update gửi `payment_mode`, `amount_paid` và `note` thuần (không nhúng payment vào note trên luồng mới). File: `_dashboard.stock-receipts.new.tsx`, `StockReceiptEditorDialog.tsx`, DTO `internal/stock_receipts/dto.go`.

**BE:** `applyReceiptPayment` trong `internal/stock_receipts/service.go`; khi **`Complete`**, nếu `total - amount_paid > 0` → tạo **một** `supplier_debts` gắn `stock_receipt_id` (`internal/supplier_debts/integrate.go`).

**Kho (đa kho):** migration `000013_warehouses_stock_ops` — `warehouses`, `warehouse_stock` (nguồn tồn theo kho); `products.stock` = tổng các kho. Nhập/bán/điều chỉnh/chuyển/kiểm kê ghi `stock_history.warehouse_id`. Helper: `internal/inventory/stockmovement.go` (`ApplyWarehouseDelta`). API: `/warehouses`, `/stock-adjustments`, `/stock-transfers`, `/stock-takes`, `/stock-movements`. FE menu **Kho hàng** (`useNavigationMenu`). Seed kho `MAIN` khi tạo tenant.

**HSD (MVP):** cột `stock_receipt_items.expiry_date` (tuỳ chọn). Khi **Complete** phiếu nhập, nếu dòng có HSD → upsert `stock_lots` (theo tenant + kho + SP + ngày HSD). Báo cáo `GET /reports/expiring-stock?days=30`; widget trên `/inventory`. **Chưa** trừ lot FEFO khi bán.

### Đơn đặt hàng NCC (purchase orders)

- Migration `000020_purchase_orders_expiry`: `purchase_orders` / `purchase_order_items`; `stock_receipts.purchase_order_id`.
- API: `internal/purchase_orders` — CRUD nháp, confirm/cancel, `POST /purchase-orders/:id/create-receipt` (phiếu nhập draft còn SL).
- FE: `/purchase-orders`, `/purchase-orders/new`, menu `purchase_orders` (manager+). Luồng: tạo PO → xác nhận → tạo phiếu nhập → nhập kho như thường (có thể ghi HSD từng dòng).

---

## Công nợ MVP (supplier AP + customer AR)

### Phạm vi đã làm (v1)

- Sổ nợ: list, chi tiết, lịch sử payment, thu/chi **một phần**, khoản **thủ công**, void.
- Tổng hợp theo đối tác: `GET /supplier-debts/summary`, `GET /customer-debts/summary`.
- Trạng thái: `open` \| `partial` \| `settled` \| `void`.
- Số còn nợ: `balance_due = total_amount - amount_paid` (denormalized `amount_paid` trên header khoản nợ).

### Không làm trong MVP

- Hạn mức, nhắc nợ tự động, Excel báo cáo công nợ (đã có **tuổi nợ / age_days** trên list).
- Đồng bộ kế toán / trừ quỹ ca khi trả NCC (chỉ ghi sổ nợ).
- Legacy `__payment__` trong `note` phiếu nhập: không dùng trên FE; chỉ `payment_mode` + `amount_paid` (migration `000016` + reset DB).

### Bảng DB (công nợ — trong baseline)

- `supplier_debts`, `supplier_debt_payments`
- `customer_debts`, `customer_debt_payments`
- FK: RESTRICT; `stock_receipt_id` / `order_id` UNIQUE nullable (một khoản tự động / một nguồn).

### API (role Manager+ trừ khi ghi chú khác)

| Nhóm | Path |
|------|------|
| NCC | `GET/POST /supplier-debts`, `GET /supplier-debts/summary`, `GET /supplier-debts/:id`, `POST .../payments`, `POST .../void` |
| Khách | `GET/POST /customer-debts`, `GET /customer-debts/summary`, `GET /customer-debts/:id`, `POST .../payments`, `POST .../void` |

Package Go mirror: `internal/supplier_debts`, `internal/customer_debts` — wire trong `server/server.go`, `server/routes.go`.

### Tích hợp sự kiện (orders + receipts)

| Sự kiện | Hành vi |
|---------|---------|
| `StockReceipt` **Complete** | Còn nợ → `CreateDebtFromStockReceiptTx` |
| `CreateOrder` | Có `customer_id` và đơn chưa paid, `net_total > 0` → `CreateDebtFromOrderTx` |
| `CancelOrder` | `VoidDebtByOrderTx` |
| `ConfirmManualPayment` (Giao dịch) | `RecordOrderPaymentTx` — settle receivable gắn đơn, tránh double-count với thu qua module công nợ |
| `POST .../debts/:id/payments` | Tăng `amount_paid`; nếu đủ và có `order_id` → có thể gọi confirm thanh toán đơn trong cùng transaction (xem `customerdebts/service.go`) |

**Idempotency:** không tạo 2 supplier debt cho cùng `stock_receipt_id` / 2 customer debt cho cùng `order_id`.

### Frontend

| Route | File |
|-------|------|
| `/supplier-debts` | `_dashboard.supplier-debts.tsx` |
| `/customer-debts` | `_dashboard.customer-debts.tsx` |
| Query | `web/src/lib/api/query/supplierDebts.ts`, `customerDebts.ts` |
| Chi tiết + ghi trả | `web/src/components/debts/PartnerDebtDetailSheet.tsx` |
| Menu | Sidebar nhóm **Khách hàng** → danh sách, **nhóm khách** (`/customer-groups`), công nợ; NCC tách riêng (`useNavigationMenu.ts`) |

---

## Retail POS & ghi nợ khách

- Retail: route retail POS (sidebar `retail_pos`); tab nhiều giỏ, barcode/search.
- Ghi nợ: đặt hàng có `customer_id`, thanh toán sau → đơn unpaid + **customer_debts**; thu tại **Công nợ khách** hoặc **Giao dịch** (matrix test dưới).

---

## Ma trận kiểm thử thủ công (công nợ)

| Kịch bản | Kỳ vọng |
|----------|---------|
| Hoàn tất nhập, trả một phần | `supplier_debts` balance đúng; trả thêm → `partial` → `settled` |
| POS ghi nợ có khách | `customer_debts` xuất hiện; thu module → đơn `paid` khi đủ |
| Khoản thủ công | POST manual; partial payment |
| Hủy đơn | receivable `void` |
| Thu full tại Giao dịch | receivable `settled`, không payment trùng |

---

## Thông báo đa kênh (notifications)

- Package: `internal/notifications` — kênh tenant (`notification_channels`), đăng ký user (`notification_subscriptions`), log giao hàng (`notification_deliveries`), device token FCM (`notification_device_tokens`, migration `000015`).
- Kênh: `email` (SMTP), `msteams_webhook`, `telegram`, `sms` (stub), `firebase` (push — credential server `FIREBASE_CREDENTIALS_JSON`, kênh tenant `config_json: {}`).
- Admin: CRUD kênh, test send, `GET/PUT /notifications/config` (JSON `notifications`: `stock_low_threshold`, `timezone`, `report_schedules`, `report_recipient_emails`), `POST /notifications/reports/test?period=daily|monthly|yearly`.
- User: `GET/PUT /notification-subscriptions/me` — ma trận sự kiện × kênh; `POST /notification-devices/register`, `DELETE /notification-devices` (FCM token).
- Sự kiện realtime: `order.created`, `order.cancelled`, `stock.low`, `supplier_debt.created`, `customer_debt.created`, `stock_receipt.completed`. Báo cáo email: `report.daily|monthly|yearly` — **chỉ** kênh email (cron `*/15 * * * *`, idempotent `notification_report_runs`).
- FE: tab **Thông báo** (`NotificationSettingsCard.tsx`), `firebase-messaging-sw.js`, `VITE_FIREBASE_*` + nút bật push trình duyệt.

---

## Lệnh hữu ích

```bash
make migrate-up          # áp migration (cần Postgres / make dev-infra)
go build ./...           # compile BE
cd web && pnpm run build # compile FE
```

sqlc: query debt nằm trong `internal/*/sql/` và repository `*.sql.go`; nếu sửa SQL thì chỉnh tay hoặc `make sqlc-generate` khi có sqlc CLI.

---

## Commit gần đây (tham chiếu)

- Migration `000017` — F&B (`dining_*`, `kitchen_status`), e-invoice (`e_invoices`), SMS thật, export Excel công nợ, trả NCC ↔ `cash_transactions`, offline queue POS `/order`.
- **Menu RBAC** — setting `menu_role_access` + `GET/PUT /settings/menu-access`; tab Cài đặt → Phân quyền & menu; sidebar + chặn deep-link theo override tenant. Override **mảng rỗng** = ẩn mục với mọi role tenant. Tenant mới vertical `retail_fmcg` / `electronics` / `fashion` → seed ẩn POS F&B (`sales_pos`, `dining_tables`, `kitchen`). Sidebar có **Giao dịch** (`/transactions`).
- `c6a4a45` — Debt ledgers MVP + stock receipt `payment_mode` / `amount_paid` + trang công nợ + luồng tạo phiếu nhập mới.
- Trước đó: stock receipts UX (modal rộng, bulk, delete API, barcode dòng).

Khi mở rộng (aging, backfill, link từ màn Customers/Suppliers), **cập nhật section tương ứng trong file này** và rule `.cursor/rules/project-domain-context.mdc`.
