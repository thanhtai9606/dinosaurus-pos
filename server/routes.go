package server

import (
	"dinosaurus-pos/internal/common/middleware"
	ws "dinosaurus-pos/internal/websocket"

	"github.com/gofiber/contrib/v3/websocket"
	"github.com/gofiber/fiber/v3"
)

func SetupRoutes(app *App, container *AppContainer) {
	hltHandler := HealthHandler(app)
	app.FiberApp.Get("/healthz", hltHandler)

	api := app.FiberApp.Group("/api/v1")

	api.Use(middleware.RateLimiter(app.RedisCache))

	api.Use("/ws", func(c fiber.Ctx) error {
		if websocket.IsWebSocketUpgrade(c) {
			return c.Next()
		}
		return fiber.ErrUpgradeRequired
	})

	authMiddleware := middleware.AuthMiddleware(app.JWT, app.Logger)
	idempotencyMiddleware := middleware.Idempotency(app.RedisCache)

	api.Get("/ws", authMiddleware, websocket.New(func(c *websocket.Conn) {
		client := ws.NewClient(container.WSHub, c)
		container.WSHub.Register(client)

		go client.WritePump()
		client.ReadPump()
	}))

	api.Get("/tenants/lookup", container.TenantHandler.LookupByCode)
	api.Post("/auth/login", container.AuthHandler.LoginHandler)
	api.Post("/auth/refresh", container.AuthHandler.RefreshHandler)
	api.Get("/auth/me", authMiddleware, container.AuthHandler.ProfileHandler)
	api.Post("/auth/add", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.AuthHandler.AddUserHandler)
	api.Put("/auth/me/avatar", authMiddleware, container.AuthHandler.UpdateAvatarHandler)
	api.Put("/auth/me/password", authMiddleware, container.AuthHandler.UpdatePasswordHandler)
	api.Post("/auth/logout", authMiddleware, container.AuthHandler.LogoutHandler)
	api.Post("/auth/switch-tenant", authMiddleware, container.AuthHandler.SwitchTenantHandler)
	api.Get("/tenants/mine", authMiddleware, container.TenantHandler.ListMine)
	api.Get("/tenants/onboarding-options", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.OnboardingOptions)
	api.Get("/tenants", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.ListAll)
	api.Post("/tenants", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.Create)
	api.Put("/tenants/:id", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.Update)
	api.Delete("/tenants/:id", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.Delete)
	api.Get("/tenants/:id/members", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.ListMembers)
	api.Post("/tenants/:id/members", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.CreateMember)
	api.Put("/tenants/:id/members/:userId", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.UpdateMember)
	api.Delete("/tenants/:id/members/:userId", authMiddleware, middleware.SuperAdminOnly(), container.TenantHandler.RemoveMember)

	api.Get("/platform/overview", authMiddleware, middleware.SuperAdminOnly(), container.PlatformHandler.Overview)
	api.Get("/platform/memberships", authMiddleware, middleware.SuperAdminOnly(), container.PlatformHandler.Memberships)
	api.Get("/platform/audit", authMiddleware, middleware.SuperAdminOnly(), container.PlatformHandler.Audits)

	api.Get("/users", authMiddleware, container.UserHandler.GetAllUsersHandler)
	api.Post("/users", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.UserHandler.CreateUserHandler)
	api.Get("/users/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.UserHandler.GetUserByIDHandler)
	api.Put("/users/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.UserHandler.UpdateUserHandler)
	api.Post("/users/:id/toggle-status", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.UserHandler.ToggleUserStatusHandler)
	api.Delete("/users/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.UserHandler.DeleteUserHandler)

	api.Get("/categories", authMiddleware, container.CategoryHandler.GetAllCategoriesHandler)
	api.Get("/categories/count", authMiddleware, container.CategoryHandler.GetCategoryCountHandler)
	api.Post("/categories", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.CategoryHandler.CreateCategoryHandler)
	api.Get("/categories/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.CategoryHandler.GetCategoryByIDHandler)
	api.Put("/categories/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.CategoryHandler.UpdateCategoryHandler)
	api.Delete("/categories/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.CategoryHandler.DeleteCategoryHandler)

	api.Post("/products", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.CreateProductHandler)
	api.Get("/products/import-prices/template", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.DownloadImportPricesTemplateHandler)
	api.Get("/products/export-prices", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.ExportProductPricesHandler)
	api.Post("/products/import-prices", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.ImportProductPricesHandler)
	api.Post("/products/:id/image", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.UploadProductImageHandler)

	// Deleted Products Management (Admin only)
	api.Get("/products/trash", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.ProductHandler.ListDeletedProductsHandler)
	api.Post("/products/trash/restore-bulk", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.ProductHandler.RestoreProductsBulkHandler)
	api.Get("/products/trash/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.ProductHandler.GetDeletedProductHandler)
	api.Post("/products/trash/:id/restore", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.ProductHandler.RestoreProductHandler)

	api.Get("/products", authMiddleware, container.ProductHandler.ListProductsHandler)
	api.Get("/products/search", authMiddleware, container.ProductHandler.SearchProductsHandler)
	api.Post("/products/search/reindex", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.ReindexProductsSearchHandler)
	api.Get("/products/lookup", authMiddleware, container.ProductHandler.LookupProductByCodeHandler)
	api.Get("/products/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.ProductHandler.GetProductHandler)
	api.Get("/products/:id/stock-history", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.GetStockHistoryHandler)
	api.Patch("/products/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.UpdateProductHandler)
	api.Put("/products/:id/sale-units", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.ReplaceSaleUnitsHandler)
	api.Delete("/products/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.ProductHandler.DeleteProductHandler)

	api.Post("/products/:product_id/options", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.CreateProductOptionHandler)
	api.Post("/products/:product_id/options/:option_id/image", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.UploadProductOptionImageHandler)
	api.Patch("/products/:product_id/options/:option_id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.UpdateProductOptionHandler)
	api.Delete("/products/:product_id/options/:option_id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.ProductHandler.DeleteProductOptionHandler)

	api.Get("/payment-methods", authMiddleware, container.PaymentMethodHandler.ListPaymentMethodsHandler)
	api.Get("/cancellation-reasons", authMiddleware, container.CancellationReasonHandler.ListCancellationReasonsHandler)
	api.Get("/activity-logs", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.ActivityLogHandler.GetActivityLogs)

	api.Post("/orders", authMiddleware, middleware.RequireIdempotencyKey(), idempotencyMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), middleware.ShiftMiddleware(container.ShiftRepo, app.Cache, app.Logger), container.OrderHandler.CreateOrderHandler)
	api.Get("/orders", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.ListOrdersHandler)
	api.Get("/orders/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.GetOrderHandler)
	api.Patch("/orders/:id/items", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.UpdateOrderItemsHandler)

	api.Post("/orders/:id/cancel", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.CancelOrderHandler)
	api.Post("/orders/:id/refund", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.RefundOrderHandler)
	api.Post("/orders/:id/apply-promotion", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.ApplyPromotionHandler)
	api.Post("/orders/:id/pay/midtrans", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.InitiateMidtransPaymentHandler)
	api.Post("/orders/:id/pay/manual", authMiddleware, middleware.RequireIdempotencyKey(), idempotencyMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.ConfirmManualPaymentHandler)
	api.Post("/orders/:id/update-status", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.UpdateOperationalStatusHandler)
	api.Get("/kitchen/tickets", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.ListKitchenTicketsHandler)
	api.Patch("/orders/:id/kitchen-status", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.OrderHandler.UpdateKitchenStatusHandler)
	api.Post("/orders/:id/e-invoice", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.EInvoiceHandler.IssueHandler)
	api.Get("/orders/:id/e-invoice", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.EInvoiceHandler.GetByOrderHandler)

	api.Post("/orders/:id/print", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.PrinterHandler.PrintInvoiceHandler)
	api.Get("/orders/:id/print-data", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier), container.PrinterHandler.GetInvoiceDataHandler)
	api.Post("/payments/midtrans-notification", container.OrderHandler.MidtransNotificationHandler)

	api.Get("/reports/dashboard-summary", authMiddleware, container.ReportHandler.GetDashboardSummaryHandler)
	api.Get("/reports/sales", authMiddleware, container.ReportHandler.GetSalesReportsHandler)
	api.Get("/reports/products", authMiddleware, container.ReportHandler.GetProductPerformanceHandler)
	api.Get("/reports/payment-methods", authMiddleware, container.ReportHandler.GetPaymentMethodPerformanceHandler)
	api.Get("/reports/cashier-performance", authMiddleware, container.ReportHandler.GetCashierPerformanceHandler)
	api.Get("/reports/cancellations", authMiddleware, container.ReportHandler.GetCancellationReportsHandler)
	api.Get("/reports/profit-summary", authMiddleware, container.ReportHandler.GetProfitSummaryHandler)
	api.Get("/reports/profit-products", authMiddleware, container.ReportHandler.GetProductProfitReportsHandler)
	api.Get("/reports/low-stock", authMiddleware, container.ReportHandler.GetLowStockProductsHandler)
	api.Get("/reports/expiring-stock", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.StockLotsHandler.ListExpiringHandler)
	api.Get("/reports/promotions", authMiddleware, container.ReportHandler.GetPromotionPerformanceHandler)
	api.Get("/reports/shift-summary", authMiddleware, container.ReportHandler.GetShiftSummaryHandler)

	promotionsReadGroup := api.Group("/promotions", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier))
	{
		promotionsReadGroup.Get("/", container.PromotionHandler.ListPromotionsHandler)
		promotionsReadGroup.Get("/:id", container.PromotionHandler.GetPromotionHandler)
	}

	promotionsWriteGroup := api.Group("/promotions", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		promotionsWriteGroup.Post("/", container.PromotionHandler.CreatePromotionHandler)
		promotionsWriteGroup.Put("/:id", container.PromotionHandler.UpdatePromotionHandler)
		promotionsWriteGroup.Delete("/:id", container.PromotionHandler.DeletePromotionHandler)
		promotionsWriteGroup.Post("/:id/restore", container.PromotionHandler.RestorePromotionHandler)
	}

	notificationGroup := api.Group("/notification-channels", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		notificationGroup.Get("/", container.NotificationHandler.ListChannelsHandler)
		notificationGroup.Post("/", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.CreateChannelHandler)
		notificationGroup.Put("/:id", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.UpdateChannelHandler)
		notificationGroup.Delete("/:id", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.DeleteChannelHandler)
		notificationGroup.Post("/:id/test", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.TestChannelHandler)
	}
	api.Get("/notification-event-types", authMiddleware, container.NotificationHandler.ListEventTypesHandler)
	api.Get("/notification-subscriptions/me", authMiddleware, container.NotificationHandler.GetMySubscriptionsHandler)
	api.Put("/notification-subscriptions/me", authMiddleware, container.NotificationHandler.UpdateMySubscriptionsHandler)
	api.Get("/notification-deliveries", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.ListDeliveriesHandler)
	api.Get("/notifications/config", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.GetTenantConfigHandler)
	api.Put("/notifications/config", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.UpdateTenantConfigHandler)
	api.Post("/notification-devices/register", authMiddleware, container.NotificationHandler.RegisterDeviceHandler)
	api.Delete("/notification-devices", authMiddleware, container.NotificationHandler.UnregisterDeviceHandler)
	api.Post("/notifications/reports/test", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleAdmin), container.NotificationHandler.TestReportEmailHandler)

	settingsGroup := api.Group("/settings", authMiddleware)
	{
		settingsGroup.Get("/branding", container.SettingsHandler.GetBrandingHandler)
		settingsGroup.Put("/branding", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateBrandingHandler)
		settingsGroup.Post("/branding/logo", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateLogoHandler)

		settingsGroup.Get("/printer", container.SettingsHandler.GetPrinterSettingsHandler)
		settingsGroup.Put("/printer", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdatePrinterSettingsHandler)

		settingsGroup.Get("/regional", container.SettingsHandler.GetRegionalSettingsHandler)
		settingsGroup.Put("/regional", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateRegionalSettingsHandler)
		settingsGroup.Post("/regional", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateRegionalSettingsHandler)

		settingsGroup.Get("/financial", container.SettingsHandler.GetFinancialSettingsHandler)
		settingsGroup.Put("/financial/currencies", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateSupportedCurrenciesHandler)
		settingsGroup.Post("/financial/currencies", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateSupportedCurrenciesHandler)
		settingsGroup.Put("/financial", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateFinancialSettingsHandler)
		settingsGroup.Post("/financial", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateFinancialSettingsHandler)

		settingsGroup.Get("/invoice", container.SettingsHandler.GetInvoiceSettingsHandler)
		settingsGroup.Put("/invoice", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateInvoiceSettingsHandler)
		settingsGroup.Post("/invoice", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateInvoiceSettingsHandler)

		settingsGroup.Get("/menu-access", container.SettingsHandler.GetMenuRoleAccessHandler)
		settingsGroup.Put("/menu-access", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SettingsHandler.UpdateMenuRoleAccessHandler)
		settingsGroup.Get("/printer/discover", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.PrinterHandler.DiscoverPrintersHandler)
		settingsGroup.Post("/printer/test", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.PrinterHandler.TestPrintHandler)
	}

	shiftGroup := api.Group("/shifts", authMiddleware)
	{
		shiftGroup.Post("/start", container.ShiftHandler.StartShiftHandler)
		shiftGroup.Post("/end", container.ShiftHandler.EndShiftHandler)
		shiftGroup.Get("/current", container.ShiftHandler.GetOpenShiftHandler)
		shiftGroup.Post("/cash-transaction", container.ShiftHandler.CreateCashTransactionHandler)
	}

	customerGroup := api.Group("/customers", authMiddleware)
	{
		customerGroup.Get("/", container.CustomerHandler.ListCustomersHandler)
		customerGroup.Post("/", middleware.RoleMiddleware(middleware.UserRoleCashier), container.CustomerHandler.CreateCustomerHandler)
		customerGroup.Get("/:id", container.CustomerHandler.GetCustomerHandler)
		customerGroup.Put("/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.CustomerHandler.UpdateCustomerHandler)
		customerGroup.Delete("/:id", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.CustomerHandler.DeleteCustomerHandler)
	}

	customerGroupsRoute := api.Group("/customer-groups", authMiddleware)
	{
		customerGroupsRoute.Get("/", container.CustomerGroupHandler.ListHandler)
		customerGroupsRoute.Post("/", middleware.RoleMiddleware(middleware.UserRoleManager), container.CustomerGroupHandler.CreateHandler)
		customerGroupsRoute.Get("/:id", container.CustomerGroupHandler.GetHandler)
		customerGroupsRoute.Put("/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.CustomerGroupHandler.UpdateHandler)
		customerGroupsRoute.Delete("/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.CustomerGroupHandler.DeleteHandler)
	}

	measurementUnitsRoute := api.Group("/measurement-units", authMiddleware)
	{
		measurementUnitsRoute.Get("/", container.MeasurementUnitHandler.ListHandler)
		measurementUnitsRoute.Post("/", middleware.RoleMiddleware(middleware.UserRoleManager), container.MeasurementUnitHandler.CreateHandler)
		measurementUnitsRoute.Get("/:id", container.MeasurementUnitHandler.GetHandler)
		measurementUnitsRoute.Put("/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.MeasurementUnitHandler.UpdateHandler)
		measurementUnitsRoute.Delete("/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.MeasurementUnitHandler.DeleteHandler)
	}

	supplierGroup := api.Group("/suppliers", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		supplierGroup.Get("/", container.SupplierHandler.ListSuppliersHandler)
		supplierGroup.Post("/", container.SupplierHandler.CreateSupplierHandler)
		supplierGroup.Get("/:id", container.SupplierHandler.GetSupplierHandler)
		supplierGroup.Put("/:id", container.SupplierHandler.UpdateSupplierHandler)
		supplierGroup.Delete("/:id", middleware.RoleMiddleware(middleware.UserRoleAdmin), container.SupplierHandler.DeleteSupplierHandler)
	}

	supplierDebtGroup := api.Group("/supplier-debts", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		supplierDebtGroup.Get("/summary", container.SupplierDebtHandler.SummaryHandler)
		supplierDebtGroup.Get("/export", container.SupplierDebtHandler.ExportHandler)
		supplierDebtGroup.Get("/", container.SupplierDebtHandler.ListHandler)
		supplierDebtGroup.Post("/", container.SupplierDebtHandler.CreateHandler)
		supplierDebtGroup.Get("/:id", container.SupplierDebtHandler.GetHandler)
		supplierDebtGroup.Post("/:id/payments", container.SupplierDebtHandler.PaymentHandler)
		supplierDebtGroup.Post("/:id/void", container.SupplierDebtHandler.VoidHandler)
	}

	customerDebtGroup := api.Group("/customer-debts", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		customerDebtGroup.Get("/summary", container.CustomerDebtHandler.SummaryHandler)
		customerDebtGroup.Get("/export", container.CustomerDebtHandler.ExportHandler)
		customerDebtGroup.Get("/", container.CustomerDebtHandler.ListHandler)
		customerDebtGroup.Post("/", container.CustomerDebtHandler.CreateHandler)
		customerDebtGroup.Get("/:id", container.CustomerDebtHandler.GetHandler)
		customerDebtGroup.Post("/:id/payments", container.CustomerDebtHandler.PaymentHandler)
		customerDebtGroup.Post("/:id/void", container.CustomerDebtHandler.VoidHandler)
	}

	purchaseOrderGroup := api.Group("/purchase-orders", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		purchaseOrderGroup.Get("/", container.PurchaseOrderHandler.ListHandler)
		purchaseOrderGroup.Post("/", container.PurchaseOrderHandler.CreateHandler)
		purchaseOrderGroup.Get("/:id", container.PurchaseOrderHandler.GetHandler)
		purchaseOrderGroup.Put("/:id", container.PurchaseOrderHandler.UpdateHandler)
		purchaseOrderGroup.Post("/:id/confirm", container.PurchaseOrderHandler.ConfirmHandler)
		purchaseOrderGroup.Post("/:id/cancel", container.PurchaseOrderHandler.CancelHandler)
		purchaseOrderGroup.Delete("/:id", container.PurchaseOrderHandler.DeleteHandler)
		purchaseOrderGroup.Post("/:id/create-receipt", container.PurchaseOrderHandler.CreateReceiptHandler)
	}

	stockReceiptGroup := api.Group("/stock-receipts", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		stockReceiptGroup.Get("/", container.StockReceiptHandler.ListHandler)
		stockReceiptGroup.Post("/", container.StockReceiptHandler.CreateHandler)
		stockReceiptGroup.Get("/:id", container.StockReceiptHandler.GetHandler)
		stockReceiptGroup.Put("/:id", container.StockReceiptHandler.UpdateHandler)
		stockReceiptGroup.Post("/:id/complete", container.StockReceiptHandler.CompleteHandler)
		stockReceiptGroup.Post("/:id/cancel", container.StockReceiptHandler.CancelHandler)
		stockReceiptGroup.Delete("/:id", container.StockReceiptHandler.DeleteHandler)
	}

	warehouseRead := api.Group("/warehouses", authMiddleware)
	{
		warehouseRead.Get("/", container.WarehouseHandler.ListHandler)
		warehouseRead.Get("/:id", container.WarehouseHandler.GetHandler)
		warehouseRead.Get("/:id/stock", container.WarehouseHandler.ListStockHandler)
	}
	api.Post("/warehouses", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.WarehouseHandler.CreateHandler)
	api.Put("/warehouses/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.WarehouseHandler.UpdateHandler)
	api.Delete("/warehouses/:id", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager), container.WarehouseHandler.DeleteHandler)

	diningGroup := api.Group("/dining", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleCashier))
	{
		diningGroup.Get("/areas", container.DiningHandler.ListAreasHandler)
		diningGroup.Post("/areas", middleware.RoleMiddleware(middleware.UserRoleManager), container.DiningHandler.CreateAreaHandler)
		diningGroup.Put("/areas/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.DiningHandler.UpdateAreaHandler)
		diningGroup.Delete("/areas/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.DiningHandler.DeleteAreaHandler)
		diningGroup.Get("/tables", container.DiningHandler.ListTablesHandler)
		diningGroup.Post("/tables", middleware.RoleMiddleware(middleware.UserRoleManager), container.DiningHandler.CreateTableHandler)
		diningGroup.Put("/tables/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.DiningHandler.UpdateTableHandler)
		diningGroup.Delete("/tables/:id", middleware.RoleMiddleware(middleware.UserRoleManager), container.DiningHandler.DeleteTableHandler)
		diningGroup.Patch("/tables/:id/status", container.DiningHandler.UpdateTableStatusHandler)
	}

	stockOpsGroup := api.Group("", authMiddleware, middleware.RoleMiddleware(middleware.UserRoleManager))
	{
		stockOpsGroup.Get("/stock-adjustments", container.StockOpsHandler.ListAdjustmentsHandler)
		stockOpsGroup.Post("/stock-adjustments", container.StockOpsHandler.CreateAdjustmentHandler)
		stockOpsGroup.Get("/stock-adjustments/:id", container.StockOpsHandler.GetAdjustmentHandler)
		stockOpsGroup.Put("/stock-adjustments/:id", container.StockOpsHandler.UpdateAdjustmentHandler)
		stockOpsGroup.Post("/stock-adjustments/:id/complete", container.StockOpsHandler.CompleteAdjustmentHandler)

		stockOpsGroup.Get("/stock-transfers", container.StockOpsHandler.ListTransfersHandler)
		stockOpsGroup.Post("/stock-transfers", container.StockOpsHandler.CreateTransferHandler)
		stockOpsGroup.Get("/stock-transfers/:id", container.StockOpsHandler.GetTransferHandler)
		stockOpsGroup.Put("/stock-transfers/:id", container.StockOpsHandler.UpdateTransferHandler)
		stockOpsGroup.Post("/stock-transfers/:id/complete", container.StockOpsHandler.CompleteTransferHandler)

		stockOpsGroup.Get("/stock-takes", container.StockOpsHandler.ListStockTakesHandler)
		stockOpsGroup.Post("/stock-takes", container.StockOpsHandler.CreateStockTakeHandler)
		stockOpsGroup.Get("/stock-takes/:id", container.StockOpsHandler.GetStockTakeHandler)
		stockOpsGroup.Put("/stock-takes/:id", container.StockOpsHandler.UpdateStockTakeHandler)
		stockOpsGroup.Post("/stock-takes/:id/post", container.StockOpsHandler.PostStockTakeHandler)

		stockOpsGroup.Get("/stock-movements", container.StockOpsHandler.ListStockMovementsHandler)
	}

	SetupFrontend(app)
}
