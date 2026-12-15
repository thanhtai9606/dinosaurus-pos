import { keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { axiosInstance } from '@/lib/api/client'
import { useRBAC } from '@/lib/auth/rbac'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

type Pagination = { current_page: number; total_page: number; total_data: number; per_page: number }

export type StockMovement = {
    id: string
    product_id: string
    warehouse_id?: string | null
    product_name: string
    warehouse_name?: string | null
    change_amount: number
    previous_stock: number
    current_stock: number
    change_type: string
    note?: string | null
    created_at: string
}

export type StockAdjustment = {
    id: string
    doc_no: string
    warehouse_id: string
    warehouse_name: string
    status: string
    reason: string
    note?: string | null
    items?: Array<{
        id: string
        product_id: string
        product_name: string
        quantity_delta: number
    }>
}

export type StockTransfer = {
    id: string
    doc_no: string
    from_warehouse_id: string
    from_warehouse_name: string
    to_warehouse_id: string
    to_warehouse_name: string
    status: string
    note?: string | null
    items?: Array<{
        id: string
        product_id: string
        product_name: string
        quantity: number
    }>
}

export type StockTake = {
    id: string
    doc_no: string
    warehouse_id: string
    warehouse_name: string
    status: string
    note?: string | null
    items?: Array<{
        id: string
        product_id: string
        product_name: string
        system_qty: number
        counted_qty?: number | null
    }>
}

export const stockMovementsQueryOptions = (params?: {
    page?: number
    limit?: number
    warehouse_id?: string
    product_id?: string
    change_type?: string
}) =>
    queryOptions({
        queryKey: ['stock-movements', params],
        queryFn: async () => {
            const res = await axiosInstance.get('/stock-movements', { params })
            const data = (res.data as { data: { movements: StockMovement[]; pagination: Pagination } }).data
            return data
        },
        placeholderData: keepPreviousData,
    })

export function stockAdjustmentsQueryOptions(params?: { page?: number; limit?: number; status?: string }) {
    return queryOptions({
        queryKey: ['stock-adjustments', params],
        queryFn: async () => {
            const res = await axiosInstance.get('/stock-adjustments', { params })
            return (res.data as { data: { adjustments: StockAdjustment[]; pagination: Pagination } }).data
        },
        placeholderData: keepPreviousData,
    })
}

export function useStockAdjustmentsQuery(params?: { page?: number; limit?: number; status?: string }) {
    const { canAccessApi } = useRBAC()
    const enabled = canAccessApi('GET', '/stock-adjustments')
    return useQuery({ ...stockAdjustmentsQueryOptions(params), enabled })
}

export function stockAdjustmentDetailQueryOptions(id: string) {
    return queryOptions({
        queryKey: ['stock-adjustments', id],
        queryFn: async () => {
            const res = await axiosInstance.get(`/stock-adjustments/${id}`)
            return (res.data as { data: StockAdjustment }).data
        },
        enabled: !!id,
    })
}

export function stockTransfersQueryOptions(params?: { page?: number; limit?: number; status?: string }) {
    return queryOptions({
        queryKey: ['stock-transfers', params],
        queryFn: async () => {
            const res = await axiosInstance.get('/stock-transfers', { params })
            return (res.data as { data: { transfers: StockTransfer[]; pagination: Pagination } }).data
        },
        placeholderData: keepPreviousData,
    })
}

export function useStockTransfersQuery(params?: { page?: number; limit?: number; status?: string }) {
    const { canAccessApi } = useRBAC()
    const enabled = canAccessApi('GET', '/stock-transfers')
    return useQuery({ ...stockTransfersQueryOptions(params), enabled })
}

export function stockTransferDetailQueryOptions(id: string) {
    return queryOptions({
        queryKey: ['stock-transfers', id],
        queryFn: async () => {
            const res = await axiosInstance.get(`/stock-transfers/${id}`)
            return (res.data as { data: StockTransfer }).data
        },
        enabled: !!id,
    })
}

export function stockTakesQueryOptions(params?: { page?: number; limit?: number; status?: string }) {
    return queryOptions({
        queryKey: ['stock-takes', params],
        queryFn: async () => {
            const res = await axiosInstance.get('/stock-takes', { params })
            return (res.data as { data: { stock_takes: StockTake[]; pagination: Pagination } }).data
        },
        placeholderData: keepPreviousData,
    })
}

export function useStockTakesQuery(params?: { page?: number; limit?: number; status?: string }) {
    const { canAccessApi } = useRBAC()
    const enabled = canAccessApi('GET', '/stock-takes')
    return useQuery({ ...stockTakesQueryOptions(params), enabled })
}

export function stockTakeDetailQueryOptions(id: string) {
    return queryOptions({
        queryKey: ['stock-takes', id],
        queryFn: async () => {
            const res = await axiosInstance.get(`/stock-takes/${id}`)
            return (res.data as { data: StockTake }).data
        },
        enabled: !!id,
    })
}

function invalidateStockCaches(qc: ReturnType<typeof useQueryClient>) {
    void qc.invalidateQueries({ queryKey: ['stock-adjustments'] })
    void qc.invalidateQueries({ queryKey: ['stock-transfers'] })
    void qc.invalidateQueries({ queryKey: ['stock-takes'] })
    void qc.invalidateQueries({ queryKey: ['stock-movements'] })
    void qc.invalidateQueries({ queryKey: ['warehouses'] })
    void qc.invalidateQueries({ queryKey: ['inventory'] })
    void qc.invalidateQueries({ queryKey: ['products'] })
}

export function useCreateAdjustmentMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/stock-adjustments')
    const mutation = useMutation({
        mutationFn: async (body: {
            warehouse_id: string
            reason: string
            note?: string
            items: Array<{ product_id: string; quantity_delta: number }>
        }) => {
            const res = await axiosInstance.post('/stock-adjustments', body)
            return (res.data as { data: StockAdjustment }).data
        },
        onSuccess: () => {
            invalidateStockCaches(qc)
            toast.success(t('stockAdjustments.messages.created'))
        },
    })
    return { ...mutation, isAllowed }
}

export function useUpdateAdjustmentMutation() {
    const qc = useQueryClient()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('PUT', '/stock-adjustments/{id}')
    const mutation = useMutation({
        mutationFn: async ({
            id,
            ...body
        }: {
            id: string
            warehouse_id: string
            reason: string
            note?: string
            items: Array<{ product_id: string; quantity_delta: number }>
        }) => {
            const res = await axiosInstance.put(`/stock-adjustments/${id}`, body)
            return (res.data as { data: StockAdjustment }).data
        },
        onSuccess: (_, v) => {
            invalidateStockCaches(qc)
            void qc.invalidateQueries({ queryKey: ['stock-adjustments', v.id] })
        },
    })
    return { ...mutation, isAllowed }
}

export function useCompleteAdjustmentMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/stock-adjustments/{id}/complete')
    const mutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await axiosInstance.post(`/stock-adjustments/${id}/complete`)
            return (res.data as { data: StockAdjustment }).data
        },
        onSuccess: () => {
            invalidateStockCaches(qc)
            toast.success(t('stockAdjustments.completed'))
        },
    })
    return { ...mutation, isAllowed }
}

export function useCreateTransferMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/stock-transfers')
    const mutation = useMutation({
        mutationFn: async (body: {
            from_warehouse_id: string
            to_warehouse_id: string
            note?: string
            items: Array<{ product_id: string; quantity: number }>
        }) => {
            const res = await axiosInstance.post('/stock-transfers', body)
            return (res.data as { data: StockTransfer }).data
        },
        onSuccess: () => {
            invalidateStockCaches(qc)
            toast.success(t('stockTransfers.messages.created'))
        },
    })
    return { ...mutation, isAllowed }
}

export function useUpdateTransferMutation() {
    const qc = useQueryClient()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('PUT', '/stock-transfers/{id}')
    const mutation = useMutation({
        mutationFn: async ({
            id,
            ...body
        }: {
            id: string
            from_warehouse_id: string
            to_warehouse_id: string
            note?: string
            items: Array<{ product_id: string; quantity: number }>
        }) => {
            const res = await axiosInstance.put(`/stock-transfers/${id}`, body)
            return (res.data as { data: StockTransfer }).data
        },
        onSuccess: (_, v) => {
            invalidateStockCaches(qc)
            void qc.invalidateQueries({ queryKey: ['stock-transfers', v.id] })
        },
    })
    return { ...mutation, isAllowed }
}

export function useCompleteTransferMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/stock-transfers/{id}/complete')
    const mutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await axiosInstance.post(`/stock-transfers/${id}/complete`)
            return (res.data as { data: StockTransfer }).data
        },
        onSuccess: () => {
            invalidateStockCaches(qc)
            toast.success(t('stockTransfers.completed'))
        },
    })
    return { ...mutation, isAllowed }
}

export function useCreateStockTakeMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/stock-takes')
    const mutation = useMutation({
        mutationFn: async (body: {
            warehouse_id: string
            note?: string
            items: Array<{ product_id: string; counted_qty?: number | null }>
        }) => {
            const res = await axiosInstance.post('/stock-takes', body)
            return (res.data as { data: StockTake }).data
        },
        onSuccess: () => {
            invalidateStockCaches(qc)
            toast.success(t('stockTakes.messages.created'))
        },
    })
    return { ...mutation, isAllowed }
}

export function useUpdateStockTakeMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('PUT', '/stock-takes/{id}')
    const mutation = useMutation({
        mutationFn: async ({
            id,
            ...body
        }: {
            id: string
            warehouse_id: string
            note?: string
            items: Array<{ product_id: string; counted_qty?: number | null }>
        }) => {
            const res = await axiosInstance.put(`/stock-takes/${id}`, body)
            return (res.data as { data: StockTake }).data
        },
        onSuccess: (_, v) => {
            invalidateStockCaches(qc)
            toast.success(t('stockTakes.messages.saved'))
            void qc.invalidateQueries({ queryKey: ['stock-takes', v.id] })
        },
    })
    return { ...mutation, isAllowed }
}

export function usePostStockTakeMutation() {
    const qc = useQueryClient()
    const { t } = useTranslation()
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('POST', '/stock-takes/{id}/post')
    const mutation = useMutation({
        mutationFn: async (id: string) => {
            const res = await axiosInstance.post(`/stock-takes/${id}/post`)
            return (res.data as { data: StockTake }).data
        },
        onSuccess: () => {
            invalidateStockCaches(qc)
            toast.success(t('stockTakes.posted'))
        },
    })
    return { ...mutation, isAllowed }
}