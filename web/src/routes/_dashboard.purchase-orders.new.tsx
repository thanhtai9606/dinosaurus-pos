import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ArrowLeft, ClipboardList, ScanBarcode } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { RetailProductSearchField } from '@/components/retail-pos/RetailProductSearchField'
import { StockReceiptLineItemsTable } from '@/components/stock-receipts/StockReceiptLineItemsTable'
import { useStockReceiptDraft } from '@/hooks/useStockReceiptDraft'
import { linesToPurchaseOrderItems } from '@/lib/stock-receipts/receiptLines'
import { useCreatePurchaseOrderMutation } from '@/lib/api/query/purchaseOrders'
import { useSuppliersListQuery } from '@/lib/api/query/suppliers'
import { useWarehousesListQuery } from '@/lib/api/query/warehouses'
import { getApiErrorMessage } from '@/lib/api/errorMessage'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { useFormatMoney } from '@/context/MoneyContext'

export const Route = createFileRoute('/_dashboard/purchase-orders/new')({
    component: PurchaseOrderNewPage,
})

function PurchaseOrderNewPage() {
    const { t } = useTranslation()
    const formatMoney = useFormatMoney()
    const navigate = useNavigate()
    const createMutation = useCreatePurchaseOrderMutation()
    const { data: suppliersData } = useSuppliersListQuery({ limit: 100 })
    const { data: warehousesData } = useWarehousesListQuery({ limit: 50, page: 1 })

    const [supplierId, setSupplierId] = useState('')
    const [warehouseId, setWarehouseId] = useState('')
    const [expectedAt, setExpectedAt] = useState('')
    const [note, setNote] = useState('')
    const [saving, setSaving] = useState(false)

    const draft = useStockReceiptDraft({
        open: true,
        receiptId: null,
        detail: undefined,
        readOnly: false,
        t,
    })

    const subtotal = useMemo(
        () => draft.lines.reduce((sum, l) => sum + l.quantity * l.unit_cost, 0),
        [draft.lines],
    )

    const warehouses = (warehousesData?.warehouses ?? []).filter((w) => w.is_active)
    useEffect(() => {
        if (warehouseId || warehouses.length === 0) return
        const def = warehouses.find((w) => w.is_default) ?? warehouses[0]
        if (def) setWarehouseId(def.id)
    }, [warehouses, warehouseId])

    const suppliers = (suppliersData?.suppliers || []).filter((s) => s.id) as { id: string; name: string }[]
    const items = linesToPurchaseOrderItems(draft.lines)
    const canSave = items.length > 0 && createMutation.isAllowed && Boolean(warehouseId || warehouses.length === 0)

    const handleSave = async () => {
        setSaving(true)
        try {
            await createMutation.mutateAsync({
                supplier_id: supplierId || undefined,
                warehouse_id: warehouseId || undefined,
                expected_at: expectedAt ? `${expectedAt}T00:00:00Z` : undefined,
                note: note || undefined,
                items,
            })
            navigate({ to: '/purchase-orders' })
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, t('purchaseOrders.messages.create_failed')))
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="flex min-h-0 flex-col gap-3 lg:h-[calc(100vh-7rem)] lg:overflow-hidden rounded-xl border bg-background">
            {!createMutation.isAllowed && (
                <Alert variant="destructive" className="mx-4 mt-4">
                    <AlertTitle>{t('purchaseOrders.messages.create_denied')}</AlertTitle>
                </Alert>
            )}
            <header className="flex shrink-0 items-center gap-2 border-b bg-muted/30 px-4 py-3">
                <Button variant="ghost" size="icon" asChild>
                    <Link to="/purchase-orders">
                        <ArrowLeft className="h-5 w-5" />
                    </Link>
                </Button>
                <ClipboardList className="h-5 w-5 text-primary" />
                <div className="flex-1">
                    <p className="text-sm font-semibold">{t('purchaseOrders.form.create_title')}</p>
                    <p className="text-xs text-muted-foreground">{t('purchaseOrders.form.subtitle')}</p>
                </div>
                <Button disabled={!canSave || saving} onClick={() => void handleSave()}>
                    {t('purchaseOrders.actions.save_draft')}
                </Button>
            </header>

            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                <div className="flex min-h-[280px] min-w-0 flex-1 flex-col">
                    <div className="flex shrink-0 items-center gap-2 border-b bg-background px-3 py-2">
                        <ScanBarcode className="h-5 w-5 shrink-0 text-primary" />
                        <RetailProductSearchField
                            wrapperClassName="w-full max-w-none shrink basis-full"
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
                    <div className="min-h-0 flex-1 p-2">
                        <StockReceiptLineItemsTable
                            lines={draft.lines}
                            readOnly={false}
                            t={t}
                            onUpdateQuantity={draft.updateQuantity}
                            onSetQuantity={draft.setQuantity}
                            onChangeSaleUnit={draft.changeSaleUnit}
                            onSetUnitCost={draft.setUnitCost}
                            onSetUnitSell={draft.setUnitSell}
                            onRemove={draft.removeLine}
                        />
                    </div>
                </div>

                <div className="w-full shrink-0 space-y-4 border-t p-4 lg:w-80 lg:border-t-0">
                    <PurchaseOrderAside
                        t={t}
                        formatMoney={formatMoney}
                        warehouses={warehouses}
                        warehouseId={warehouseId}
                        onWarehouseChange={setWarehouseId}
                        suppliers={suppliers}
                        supplierId={supplierId}
                        onSupplierChange={setSupplierId}
                        expectedAt={expectedAt}
                        onExpectedAtChange={setExpectedAt}
                        note={note}
                        onNoteChange={setNote}
                        subtotal={subtotal}
                        lineCount={draft.lines.length}
                    />
                </div>
            </div>
        </div>
    )
}

function PurchaseOrderAside(props: {
    t: (key: string, fallback?: string) => string
    formatMoney: (n: number) => string
    warehouses: { id: string; name: string }[]
    warehouseId: string
    onWarehouseChange: (v: string) => void
    suppliers: { id: string; name: string }[]
    supplierId: string
    onSupplierChange: (v: string) => void
    expectedAt: string
    onExpectedAtChange: (v: string) => void
    note: string
    onNoteChange: (v: string) => void
    subtotal: number
    lineCount: number
}) {
    const {
        t,
        formatMoney,
        warehouses,
        warehouseId,
        onWarehouseChange,
        suppliers,
        supplierId,
        onSupplierChange,
        expectedAt,
        onExpectedAtChange,
        note,
        onNoteChange,
        subtotal,
        lineCount,
    } = props
    return (
        <>
            {warehouses.length > 0 && (
                <div className="space-y-2">
                    <Label>{t('stockReceipts.fields.warehouse')}</Label>
                    <Select value={warehouseId} onValueChange={onWarehouseChange}>
                        <SelectTrigger>
                            <SelectValue placeholder={t('stockReceipts.fields.warehouse')} />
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
            )}
            <div className="space-y-2">
                <Label>{t('stockReceipts.fields.supplier')}</Label>
                <Select value={supplierId} onValueChange={onSupplierChange}>
                    <SelectTrigger>
                        <SelectValue placeholder={t('stockReceipts.fields.supplier_placeholder')} />
                    </SelectTrigger>
                    <SelectContent>
                        {suppliers.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                                {s.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="space-y-2">
                <Label>{t('purchaseOrders.fields.expected_at')}</Label>
                <Input type="date" value={expectedAt} onChange={(e) => onExpectedAtChange(e.target.value)} />
            </div>
            <div className="space-y-2">
                <Label>{t('stockReceipts.fields.note')}</Label>
                <Textarea value={note} onChange={(e) => onNoteChange(e.target.value)} rows={3} />
            </div>
            <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1">
                <p>
                    {t('stockReceipts.form.line_count', { count: lineCount })}
                </p>
                <p className="font-semibold">
                    {t('purchaseOrders.fields.estimated_total')}: {formatMoney(subtotal)}
                </p>
            </div>
        </>
    )
}