import { queryOptions, useQuery } from '@tanstack/react-query'
import { axiosInstance } from '../client'
import { useRBAC } from '@/lib/auth/rbac'

export type ExpiringStockLot = {
    id: string
    warehouse_id: string
    warehouse_name: string
    product_id: string
    product_name: string
    product_sku?: string | null
    product_barcode?: string | null
    expiry_date: string
    quantity_on_hand: number
    days_until_expiry: number
}

export function expiringStockQueryOptions(days = 30) {
    return queryOptions({
        queryKey: ['reports', 'expiring-stock', days] as const,
        queryFn: async () => {
            const res = await axiosInstance.get<{ data: ExpiringStockLot[] }>('/reports/expiring-stock', {
                params: { days },
            })
            return res.data.data
        },
    })
}

export function useExpiringStockQuery(days = 30) {
    const { canAccessApi } = useRBAC()
    const isAllowed = canAccessApi('GET', '/reports/expiring-stock')
    return { ...useQuery({ ...expiringStockQueryOptions(days), enabled: isAllowed }), isAllowed }
}