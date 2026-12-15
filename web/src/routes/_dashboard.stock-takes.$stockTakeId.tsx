import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ScanBarcode } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { RetailProductSearchField } from '@/components/retail-pos/RetailProductSearchField'
import { useStockOpsProductLines } from '@/hooks/useStockOpsProductLines'
import {
    stockTakeDetailQueryOptions,
    usePostStockTakeMutation,
    useUpdateStockTakeMutation,
} from '@/lib/api/query/stockOps'
import { getApiErrorMessage } from '@/lib/api/errorMessage'
import { fetchProductByCode } from '@/lib/products/lookupProduct'
import type { Product } from '@/lib/api/query/products'

export const Route = createFileRoute('/_dashboard/stock-takes/$stockTakeId')({
    component: StockTakeDetailPage,
})

type CountLine = {
    product_id: string
    product_name: string
    system_qty: number
    counted_qty: number
}

function StockTakeDetailPage() {
    const { t } = useTranslation()
    const { stockTakeId } = Route.useParams()
    const { data, isLoading, refetch } = useQuery(stockTakeDetailQueryOptions(stockTakeId))
    const updateMut = useUpdateStockTakeMutation()
    const postMut = usePostStockTakeMutation()
    const draft = useStockOpsProductLines({ t })

    const [lines, setLines] = useState<CountLine[]>([])
    const editable = data?.status === 'draft' || data?.status === 'counting'

    useEffect(() => {
        if (!data?.items) return
        setLines(
            data.items.map((it) => ({
                product_id: it.product_id,
                product_name: it.product_name,
                system_qty: it.system_qty,
                counted_qty: it.counted_qty ?? it.system_qty,
            })),
        )
    }, [data])

    const variance = useMemo(
        () => lines.reduce((n, l) => n + Math.abs(l.counted_qty - l.system_qty), 0),
        [lines],
    )

    const setCounted = (productId: string, value: number) => {
        setLines((prev) => prev.map((l) => (l.product_id === productId ? { ...l, counted_qty: value } : l)))
    }

    const mergeNewProduct = async (product: Product) => {
        if (!product.id || !editable || !data) return
        if (lines.some((l) => l.product_id === product.id)) {
            await draft.addProduct(product)
            return
        }
        setLines((prev) => [
            ...prev,
            {
                product_id: product.id,
                product_name: product.name ?? '',
                system_qty: 0,
                counted_qty: 1,
            },
        ])
        draft.setSearch('')
    }

    const save = async () => {
        if (!data) return
        try {
            await updateMut.mutateAsync({
                id: data.id,
                warehouse_id: data.warehouse_id,
                note: data.note ?? undefined,
                items: lines.map((l) => ({
                    product_id: l.product_id,
                    counted_qty: l.counted_qty,
                })),
            })
            refetch()
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, t('stockTakes.save_failed')))
        }
    }

    const post = async () => {
        if (!data) return
        try {
            if (editable) {
                await updateMut.mutateAsync({
                    id: data.id,
                    warehouse_id: data.warehouse_id,
                    note: data.note ?? undefined,
                    items: lines.map((l) => ({
                        product_id: l.product_id,
                        counted_qty: l.counted_qty,
                    })),
                })
            }
            await postMut.mutateAsync(data.id)
            refetch()
        } catch (err: unknown) {
            toast.error(getApiErrorMessage(err, t('stockTakes.post_failed')))
        }
    }

    if (isLoading || !data) {
        return <div className="p-4 text-muted-foreground">{t('common.loading', 'Đang tải…')}</div>
    }

    return (
        <div className="flex flex-col gap-4 p-4">
            <header className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" size="icon" asChild>
                    <Link to="/stock-takes">
                        <ArrowLeft className="h-5 w-5" />
                    </Link>
                </Button>
                <div className="flex-1">
                    <h1 className="text-lg font-semibold font-mono">{data.doc_no}</h1>
                    <p className="text-sm text-muted-foreground">
                        {data.warehouse_name} · {t(`stockTakes.status.${data.status}`, data.status)}
                    </p>
                </div>
                {editable && updateMut.isAllowed && (
                    <Button variant="outline" disabled={updateMut.isPending} onClick={() => void save()}>
                        {t('stockTakes.save')}
                    </Button>
                )}
                {editable && postMut.isAllowed && (
                    <Button disabled={postMut.isPending || lines.length === 0} onClick={() => void post()}>
                        {t('stockTakes.post')}
                    </Button>
                )}
            </header>

            {editable && (
                <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-2">
                    <ScanBarcode className="h-5 w-5 shrink-0 text-primary" />
                    <RetailProductSearchField
                        wrapperClassName="w-full"
                        placeholder={t('stockReceipts.form.search_placeholder')}
                        value={draft.search}
                        onChange={draft.setSearch}
                        inputRef={draft.searchRef}
                        onSubmit={async (raw) => {
                            try {
                                const product = await fetchProductByCode(raw.trim())
                                await mergeNewProduct(product)
                            } catch {
                                toast.error(t('stockOps.messages.product_not_found'))
                            }
                        }}
                        onPickProduct={mergeNewProduct}
                        busy={draft.scanning}
                        t={t}
                    />
                </div>
            )}

            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>{t('stockTakes.lines', { count: lines.length })}</span>
                <span>·</span>
                <span>{t('stockTakes.variance_units', { count: variance })}</span>
            </div>

            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('products.table.name')}</TableHead>
                            <TableHead className="text-right w-28">{t('stockTakes.system_qty')}</TableHead>
                            <TableHead className="text-right w-32">{t('stockTakes.counted_qty')}</TableHead>
                            <TableHead className="text-right w-24">{t('stockTakes.diff')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {lines.map((line) => {
                            const diff = line.counted_qty - line.system_qty
                            return (
                                <TableRow key={line.product_id}>
                                    <TableCell className="font-medium">{line.product_name}</TableCell>
                                    <TableCell className="text-right">{line.system_qty}</TableCell>
                                    <TableCell className="text-right">
                                        {editable ? (
                                            <Input
                                                type="number"
                                                min={0}
                                                className="ml-auto h-8 w-24 text-right"
                                                value={line.counted_qty}
                                                onChange={(e) => setCounted(line.product_id, Number(e.target.value))}
                                            />
                                        ) : (
                                            line.counted_qty
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Badge variant={diff === 0 ? 'outline' : diff > 0 ? 'secondary' : 'destructive'}>
                                            {diff > 0 ? `+${diff}` : diff}
                                        </Badge>
                                    </TableCell>
                                </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
            </div>
        </div>
    )
}