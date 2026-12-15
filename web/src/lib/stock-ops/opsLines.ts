import type { Product } from '@/lib/api/query/products'

export type StockOpsLine = {
    product: Product
    quantity: number
}

export function opsLineKey(productId: string) {
    return productId
}

export function addProductLine(lines: StockOpsLine[], product: Product, qty = 1): StockOpsLine[] {
    if (!product.id) return lines
    const existing = lines.find((l) => l.product.id === product.id)
    if (existing) {
        return lines.map((l) =>
            l.product.id === product.id ? { ...l, quantity: l.quantity + qty, product } : l,
        )
    }
    return [...lines, { product, quantity: qty }]
}

export function setLineQuantity(lines: StockOpsLine[], productId: string, quantity: number): StockOpsLine[] {
    return lines.map((l) => (l.product.id === productId ? { ...l, quantity } : l))
}

export function removeLine(lines: StockOpsLine[], productId: string): StockOpsLine[] {
    return lines.filter((l) => l.product.id !== productId)
}