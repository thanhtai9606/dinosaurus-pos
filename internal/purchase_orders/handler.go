package purchase_orders

import (
	"errors"

	"dinosaurus-pos/internal/common"
	"dinosaurus-pos/pkg/logger"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

type Handler struct {
	service *Service
	log     logger.ILogger
}

func NewHandler(service *Service, log logger.ILogger) *Handler {
	return &Handler{service: service, log: log}
}

func (h *Handler) CreateHandler(c fiber.Ctx) error {
	var req CreatePurchaseOrderRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid request body"})
	}
	resp, err := h.service.Create(c.RequestCtx(), req)
	if err != nil {
		return h.mapErr(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(common.SuccessResponse{Message: "Purchase order created", Data: resp})
}

func (h *Handler) GetHandler(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid ID"})
	}
	resp, err := h.service.Get(c.RequestCtx(), id)
	if err != nil {
		return h.mapErr(c, err)
	}
	return c.JSON(common.SuccessResponse{Message: "OK", Data: resp})
}

func (h *Handler) ListHandler(c fiber.Ctx) error {
	var req ListPurchaseOrdersRequest
	if err := c.Bind().Query(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid query"})
	}
	resp, err := h.service.List(c.RequestCtx(), req)
	if err != nil {
		return h.mapErr(c, err)
	}
	return c.JSON(common.SuccessResponse{Message: "OK", Data: resp})
}

func (h *Handler) UpdateHandler(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid ID"})
	}
	var req UpdatePurchaseOrderRequest
	if err := c.Bind().Body(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid request body"})
	}
	resp, err := h.service.UpdateDraft(c.RequestCtx(), id, req)
	if err != nil {
		return h.mapErr(c, err)
	}
	return c.JSON(common.SuccessResponse{Message: "Purchase order updated", Data: resp})
}

func (h *Handler) ConfirmHandler(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid ID"})
	}
	resp, err := h.service.Confirm(c.RequestCtx(), id)
	if err != nil {
		return h.mapErr(c, err)
	}
	return c.JSON(common.SuccessResponse{Message: "Purchase order confirmed", Data: resp})
}

func (h *Handler) CancelHandler(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid ID"})
	}
	resp, err := h.service.Cancel(c.RequestCtx(), id)
	if err != nil {
		return h.mapErr(c, err)
	}
	return c.JSON(common.SuccessResponse{Message: "Purchase order cancelled", Data: resp})
}

func (h *Handler) DeleteHandler(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid ID"})
	}
	if err := h.service.Delete(c.RequestCtx(), id); err != nil {
		return h.mapErr(c, err)
	}
	return c.JSON(common.SuccessResponse{Message: "Purchase order deleted"})
}

func (h *Handler) CreateReceiptHandler(c fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: "Invalid ID"})
	}
	resp, err := h.service.CreateReceiptFromPO(c.RequestCtx(), id)
	if err != nil {
		return h.mapErr(c, err)
	}
	return c.Status(fiber.StatusCreated).JSON(common.SuccessResponse{Message: "Stock receipt draft created", Data: resp})
}

func (h *Handler) mapErr(c fiber.Ctx, err error) error {
	if errors.Is(err, common.ErrNotFound) {
		return c.Status(fiber.StatusNotFound).JSON(common.ErrorResponse{Message: "Not found"})
	}
	if errors.Is(err, common.ErrInvalidState) || errors.Is(err, common.ErrInvalidInput) {
		return c.Status(fiber.StatusBadRequest).JSON(common.ErrorResponse{Message: err.Error()})
	}
	h.log.Errorf("purchase order handler", "error", err)
	return c.Status(fiber.StatusInternalServerError).JSON(common.ErrorResponse{Message: "Internal error"})
}