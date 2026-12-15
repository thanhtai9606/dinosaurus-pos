import type { DebtStatus } from '@/lib/api/query/supplierDebts'
import { LIST_SCOPES } from '@/stores/list-scopes'
import { primeListFilters, useListStore } from '@/stores/create-list-store'

export type SupplierDebtsListFilters = {
    supplierId?: string
    status?: DebtStatus
}

const storeConfig = {
    limit: 15,
    defaultFilters: {
        supplierId: undefined,
        status: undefined,
    } satisfies SupplierDebtsListFilters,
}

export function useSupplierDebtsListStore() {
    return useListStore(LIST_SCOPES.supplierDebts, storeConfig)
}

export function primeSupplierDebtsFilter(supplierId: string) {
    primeListFilters(LIST_SCOPES.supplierDebts, storeConfig, { supplierId })
}