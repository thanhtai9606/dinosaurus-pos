import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ScanBarcode, Warehouse } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RetailProductSearchField } from '@/components/retail-pos/RetailProductSearchField'
import { StockOpsLinesTable } from '@/components/stock-ops/StockOpsLinesTable'
import { useStockOpsProductLines } from '@/hooks/useStockOpsProductLines'
import { warehouseStockQueryOptions, useWarehousesListQuery } from '@/lib/api/query/warehouses'
import { useCreateStockTakeMutation } from '@/lib/api/query/stockOps'
import { getApiErrorMessage } from '@/lib/api/errorMessage'
import type { Product } from '@/lib/api/query/products'
import type { StockOpsLine } from '@/lib/stock-ops/opsLines'

export const Route = createFileRoute('/_dashboard/stock-takes/new')({
    component: NewStockTakePage,
})

function NewStockTakePage() {
    const { t } = useTranslation()
    const nav = useNavigate()
    const createMut = useCreateStockTakeMutation()
    const { data: whList } = useWarehousesListQuery({ limit: 50, page: 1 })
    const draft = useStockOpsProductLines({ t })

    const [warehouseId, setWarehouseId] = useState('')
    const [note, setNote] = useState('')
    const [saving, setSaving] = useState(false)

    const warehouses = (whList?.warehouses ?? []).filter((w) => w.is_active)
    useEffect(() => {
        if (warehouseId || warehouses.length === 0) return
        const def = warehouses.find((w) => w.is_default) ?? warehouses[0]
        if (def) setWarehouseId(def.id)
    }, [warehouses, warehouseId])

    const { refetch: loadStock, isFetching: loadingStock } = useQuery({
        ...warehouseStockQueryOptions(warehouseId, { limit: 500, page: 1 }),
        enabled: false,
    })

    const importWarehouseStock = async () => {
        if (!warehouseId) return
        const { data } = await loadStock()
        const lines: StockOpsLine[] = (data?.lines ?? []).map((row) => ({
            product: {
                id: row.product_id,
                name: row.product_name,
                sku: row.sku ?? undefined,
                barcode: undefined,
            } as Product,
            quantity: row.quantity,
        }))
        draft.setLines(lines)
        toast.success(t('stockTakes.imported', { count: lines.length }))
    }

    const items = draft.lines
        .filter((l) => l.product.id)
        .map((l) => ({
            product_id: l.product.id!,
            counted_qty: Math.max(0, Math.trunc(l.quantity)),
        }))

    const canCreate = Boolean(warehouseId) && items.length > 0 && createMut.isAllowed

    const handleCreate = async () => {
        setSaving(true)
        try {
            const doc = await createMut.mutateAsync({
                warehouse_id: warehouseId,
                note: note || undefined,
                items,
            })
            nav({ to: '/stock-takes/$stockTakeId', params: { stockTakeId: doc.id } })
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, t('stockTakes.create_failed')))
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="flex min-h-0 flex-col gap-3 rounded-xl border bg-background p-4">
            <header className="flex flex-wrap items-center gap-2 border-b pb-3">
                <Button variant="ghost" size="icon" asChild>
                    <Link to="/stock-takes">
                        <ArrowLeft className="h-5 w-5" />
                    </Link>
                </Button>
                <div className="flex-1">
                    <h1 className="text-lg font-semibold">{t('stockTakes.new')}</h1>
                    <p className="text-xs text-muted-foreground">{t('stockTakes.form_subtitle')}</p>
                </div>
                <Button disabled={!canCreate || saving} onClick={() => void handleCreate()}>
                    {t('stockTakes.start_session')}
                </Button>
            </header>

            <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border bg-muted/30 p-2">
                            <ScanBarcode className="h-5 w-5 shrink-0 text-primary" />
                            <RetailProductSearchField
                                wrapperClassName="w-full"
                                placeholder={t('stockReceipts.form.search_placeholder')}
                                value={draft.search}
                                onChange={draft.setSearch}
                                inputRef={draft.searchRef}
                                onSubmit={draft.resolveAndAdd}
                                onPickProduct={draft.addProduct}
                                busy={draft.scanning}
                                t={t}
                            />
                        </div>
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={!warehouseId || loadingStock}
                            onClick={() => void importWarehouseStock()}
                        >
                            <Warehouse className="mr-2 h-4 w-4" />
                            {t('stockTakes.load_warehouse')}
                        </Button>
                    </div>
                    <StockOpsLinesTable
                        lines={draft.lines}
                        quantityLabel={t('stockTakes.counted_qty')}
                        quantityHint={t('stockTakes.counted_hint')}
                        t={t}
                        onSetQuantity={draft.setQuantity}
                        onRemove={draft.remove}
                    />
                </div>
                <aside className="space-y-3 rounded-lg border p-3">
                    <div className="space-y-1.5">
                        <Label>{t('stockTakes.warehouse')}</Label>
                        <Select value={warehouseId} onValueChange={setWarehouseId}>
                            <SelectTrigger>
                                <SelectValue placeholder={t('stockAdjustments.pick_warehouse')} />
                            </SelectTrigger>
                            <SelectContent>
                                {warehouses.map((w) => (
                                    <SelectItem key={w.id} value={w.id}>
                                        {w.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1.5">
                        <Label>{t('stockReceipts.fields.note')}</Label>
                        <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
                    </div>
                </aside>
            </div>
        </div>
    )
}