import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ScanBarcode } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RetailProductSearchField } from '@/components/retail-pos/RetailProductSearchField'
import { StockOpsLinesTable } from '@/components/stock-ops/StockOpsLinesTable'
import { useStockOpsProductLines } from '@/hooks/useStockOpsProductLines'
import { useWarehousesListQuery } from '@/lib/api/query/warehouses'
import { useCompleteAdjustmentMutation, useCreateAdjustmentMutation } from '@/lib/api/query/stockOps'
import { getApiErrorMessage } from '@/lib/api/errorMessage'

export const Route = createFileRoute('/_dashboard/stock-adjustments/new')({
    component: NewStockAdjustmentPage,
})

function NewStockAdjustmentPage() {
    const { t } = useTranslation()
    const nav = useNavigate()
    const createMut = useCreateAdjustmentMutation()
    const completeMut = useCompleteAdjustmentMutation()
    const { data: whList } = useWarehousesListQuery({ limit: 50, page: 1 })
    const draft = useStockOpsProductLines({ t })

    const [warehouseId, setWarehouseId] = useState('')
    const [reason, setReason] = useState('correction')
    const [note, setNote] = useState('')
    const [busy, setBusy] = useState<'draft' | 'complete' | null>(null)

    const warehouses = (whList?.warehouses ?? []).filter((w) => w.is_active)
    useEffect(() => {
        if (warehouseId || warehouses.length === 0) return
        const def = warehouses.find((w) => w.is_default) ?? warehouses[0]
        if (def) setWarehouseId(def.id)
    }, [warehouses, warehouseId])

    const items = draft.lines
        .filter((l) => l.product.id && l.quantity !== 0)
        .map((l) => ({ product_id: l.product.id!, quantity_delta: Math.trunc(l.quantity) }))

    const canSave = Boolean(warehouseId) && items.length > 0 && createMut.isAllowed

    const buildBody = () => ({
        warehouse_id: warehouseId,
        reason,
        note: note || undefined,
        items,
    })

    const saveDraft = async () => {
        setBusy('draft')
        try {
            await createMut.mutateAsync(buildBody())
            nav({ to: '/stock-adjustments' })
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, t('stockAdjustments.create_failed')))
        } finally {
            setBusy(null)
        }
    }

    const saveAndComplete = async () => {
        setBusy('complete')
        try {
            const doc = await createMut.mutateAsync(buildBody())
            if (completeMut.isAllowed && doc.id) {
                await completeMut.mutateAsync(doc.id)
            }
            nav({ to: '/stock-adjustments' })
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, t('stockAdjustments.complete_failed')))
        } finally {
            setBusy(null)
        }
    }

    return (
        <div className="flex min-h-0 flex-col gap-3 rounded-xl border bg-background p-4">
            <header className="flex flex-wrap items-center gap-2 border-b pb-3">
                <Button variant="ghost" size="icon" asChild>
                    <Link to="/stock-adjustments">
                        <ArrowLeft className="h-5 w-5" />
                    </Link>
                </Button>
                <div className="flex-1">
                    <h1 className="text-lg font-semibold">{t('stockAdjustments.new')}</h1>
                    <p className="text-xs text-muted-foreground">{t('stockAdjustments.form_subtitle')}</p>
                </div>
                <Button variant="outline" disabled={!canSave || busy !== null} onClick={() => void saveDraft()}>
                    {t('stockAdjustments.save_draft')}
                </Button>
                <Button disabled={!canSave || !completeMut.isAllowed || busy !== null} onClick={() => void saveAndComplete()}>
                    {t('stockAdjustments.save_and_complete')}
                </Button>
            </header>

            <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                <div className="space-y-3">
                    <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2">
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
                    <StockOpsLinesTable
                        lines={draft.lines}
                        allowNegative
                        quantityLabel={t('stockAdjustments.delta')}
                        quantityHint={t('stockAdjustments.delta_hint')}
                        t={t}
                        onSetQuantity={draft.setQuantity}
                        onRemove={draft.remove}
                    />
                </div>
                <aside className="space-y-3 rounded-lg border p-3">
                    <div className="space-y-1.5">
                        <Label>{t('stockAdjustments.warehouse')}</Label>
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
                        <Label>{t('stockAdjustments.reason')}</Label>
                        <Select value={reason} onValueChange={setReason}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="correction">{t('stockAdjustments.reasons.correction')}</SelectItem>
                                <SelectItem value="damage">{t('stockAdjustments.reasons.damage')}</SelectItem>
                                <SelectItem value="restock">{t('stockAdjustments.reasons.restock')}</SelectItem>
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