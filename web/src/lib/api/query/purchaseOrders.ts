import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { axiosInstance } from '../client'
import { useRBAC } from '@/lib/auth/rbac'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'

export type POItem = {
    id?: string
    product_id: string
    product_name?: string
    product_unit_id?: string
    quantity_ordered: number
    quantity_received?: number
    quantity_remaining?: number
    unit_cost: number
}

export type PurchaseOrder = {
    id: string
    po_no: string
    supplier_id?: string | null
    supplier_name?: string | null
    status: string
    expected_at?: string | null
    note?: string | null
    items?: POItem[]
    created_at: string
    updated_at: string
}

export type PagedPurchaseOrders = {
    orders: Omit<PurchaseOrder, 'items'>[]
    pagination: { current_page: number; total_page: number; total_data: number; per_page: number }
}

export function purchaseOrdersListQueryOptions(params: { page?: number; limit?: number; status?: string }) {
    return queryOptions({
        queryKey: ['purchase-orders', params] as const,
        queryFn: async () => {
            const res = await axiosInstance.get<{ data: PagedPurchaseOrders }>('/purchase-orders', { params })
            return res.data.data
        },
    })
}

export function purchaseOrderDetailQueryOptions(id: string) {
    return queryOptions({
        queryKey: ['purchase-orders', id] as const,
        queryFn: async () => {
            const res = await axiosInstance.get<{ data: PurchaseOrder }>(`/purchase-orders/${id}`)
            return res.data.data
        },
        enabled: !!id,
    })
}

export function useConfirmPOMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/purchase-orders/{id}/confirm')
    const mutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await axiosInstance.post<{ data: PurchaseOrder }>(`/purchase-orders/${id}/confirm`)
            return res.data.data
        },
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: ['purchase-orders'] })
            toast.success(t('purchaseOrders.messages.confirmed'))
        },
    })
    return { ...mutation, isAllowed }
}

export function useCreateReceiptFromPOMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/purchase-orders/{id}/create-receipt')
    const mutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await axiosInstance.post<{ data: { stock_receipt_id: string } }>(
                `/purchase-orders/${id}/create-receipt`,
            )
            return res.data.data
        },
        onSuccess: (data) => {
            void qc.invalidateQueries({ queryKey: ['purchase-orders'] })
            void qc.invalidateQueries({ queryKey: ['stock-receipts'] })
            toast.success(t('purchaseOrders.messages.receipt_created', { id: data.stock_receipt_id }))
        },
    })
    return { ...mutation, isAllowed }
}

export function usePurchaseOrdersListQuery(params: { page?: number; limit?: number; status?: string }) {
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('GET', '/purchase-orders')
    return { ...useQuery({ ...purchaseOrdersListQueryOptions(params), enabled: isAllowed }), isAllowed }
}

export type CreatePurchaseOrderBody = {
    supplier_id?: string
    warehouse_id?: string
    expected_at?: string
    note?: string
    items: Array<{
        product_id: string
        product_unit_id?: string
        quantity: number
        unit_cost: number
    }>
}

export function useCreatePurchaseOrderMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/purchase-orders')
    const mutation = useMutation({
        mutationFn: async (body: CreatePurchaseOrderBody) => {
            const res = await axiosInstance.post<{ data: PurchaseOrder }>('/purchase-orders', body)
            return res.data.data
        },
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: ['purchase-orders'] })
            toast.success(t('purchaseOrders.messages.created'))
        },
    })
    return { ...mutation, isAllowed }
}