import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Product } from '@/lib/api/query/products'
import { fetchProductByCode, fetchProductDetail } from '@/lib/products/lookupProduct'
import { addProductLine, removeLine, setLineQuantity, type StockOpsLine } from '@/lib/stock-ops/opsLines'

type Options = {
    t: (key: string, fallback?: string) => string
}

export function useStockOpsProductLines({ t }: Options) {
    const [lines, setLines] = useState<StockOpsLine[]>([])
    const [search, setSearch] = useState('')
    const [scanning, setScanning] = useState(false)
    const searchRef = useRef<HTMLInputElement>(null)

    const addProduct = useCallback(async (product: Product) => {
        let detail = product
        if (product.id) {
            try {
                detail = await fetchProductDetail(product.id)
            } catch {
                detail = product
            }
        }
        if (!detail.id) return
        setLines((prev) => addProductLine(prev, detail, 1))
        setSearch('')
        searchRef.current?.focus()
    }, [])

    const resolveAndAdd = useCallback(
        async (raw: string) => {
            const code = raw.trim()
            if (!code) return
            setScanning(true)
            try {
                const product = await fetchProductByCode(code)
                await addProduct(product)
            } catch {
                toast.error(t('stockOps.messages.product_not_found'))
            } finally {
                setScanning(false)
            }
        },
        [addProduct, t],
    )

    const setQuantity = useCallback((productId: string, quantity: number) => {
        setLines((prev) => setLineQuantity(prev, productId, quantity))
    }, [])

    const remove = useCallback((productId: string) => {
        setLines((prev) => removeLine(prev, productId))
    }, [])

    const replaceLines = useCallback((next: StockOpsLine[]) => {
        setLines(next)
    }, [])

    return {
        lines,
        setLines: replaceLines,
        search,
        setSearch,
        scanning,
        searchRef,
        addProduct,
        resolveAndAdd,
        setQuantity,
        remove,
    }
}