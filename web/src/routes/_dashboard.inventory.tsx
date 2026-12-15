import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, queryOptions } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useServerListState } from '@/hooks/use-server-list-state'
import { LIST_SCOPES } from '@/stores/list-scopes'
import { axiosInstance } from '@/lib/api/client'
import { ListPagination } from '@/components/pagination'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { PackagePlus, AlertTriangle } from 'lucide-react'
import { useExpiringStockQuery } from '@/lib/api/query/expiringStock'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type InventoryList = {
    products: Array<{
        id: string
        name: string
        code?: string | null
        sku?: string | null
        stock: number
        min_stock: number
        unit?: string
    }>
    pagination: { current_page: number; total_page: number; total_data: number; per_page: number }
}

const inventoryQueryOptions = (params: { page?: number; limit?: number; low_stock_only?: boolean }) =>
    queryOptions<InventoryList>({
        queryKey: ['inventory', params],
        queryFn: async () => {
            const res = await axiosInstance.get('/products', {
                params: {
                    page: params.page,
                    limit: params.limit,
                    low_stock_only: params.low_stock_only || undefined,
                },
            })
            return (res.data as { data: InventoryList }).data
        },
    })

export const Route = createFileRoute('/_dashboard/inventory')({
    component: InventoryPage,
})

function InventoryPage() {
    const { t } = useTranslation()
    const { page, limit, onPageChange, onLimitChange, resetPage } = useServerListState({
        scope: LIST_SCOPES.inventory,
        limit: 20,
    })
    const [lowStockOnly, setLowStockOnly] = useState(false)

    useEffect(() => {
        resetPage()
    }, [lowStockOnly, resetPage])
    const listParams = useMemo(
        () => ({ page, limit, low_stock_only: lowStockOnly || undefined }),
        [page, limit, lowStockOnly],
    )
    const { data } = useQuery(inventoryQueryOptions(listParams))
    const [expiryDays, setExpiryDays] = useState(30)
    const { data: expiringLots, isAllowed: canViewExpiring } = useExpiringStockQuery(expiryDays)

    return (
        <div className="space-y-4 p-4">
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                        <CardTitle>{t('inventory.title')}</CardTitle>
                        <CardDescription>{t('inventory.description')}</CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button asChild>
                            <Link to="/stock-receipts/new">
                                <PackagePlus className="mr-2 h-4 w-4" />
                                {t('inventory.create_receipt')}
                            </Link>
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center gap-2">
                        <Switch checked={lowStockOnly} onCheckedChange={setLowStockOnly} />
                        <Label>{t('inventory.low_stock_only')}</Label>
                    </div>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('products.fields.code', 'P-code')}</TableHead>
                                <TableHead>{t('products.fields.sku')}</TableHead>
                                <TableHead>{t('products.table.name')}</TableHead>
                                <TableHead className="text-right">{t('products.table.stock')}</TableHead>
                                <TableHead className="text-right">{t('products.fields.min_stock')}</TableHead>
                                <TableHead>{t('products.fields.unit')}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(data?.products || []).map((p) => (
                                <TableRow key={p.id}>
                                    <TableCell className="font-mono text-xs">{p.code || '—'}</TableCell>
                                    <TableCell>{p.sku || '—'}</TableCell>
                                    <TableCell className="font-medium">{p.name}</TableCell>
                                    <TableCell
                                        className={`text-right font-medium ${p.stock <= (p.min_stock ?? 0) ? 'text-destructive' : ''}`}
                                    >
                                        {p.stock}
                                    </TableCell>
                                    <TableCell className="text-right">{p.min_stock ?? 0}</TableCell>
                                    <TableCell>{p.unit || 'pcs'}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {data?.pagination ? (
                        <ListPagination
                            pagination={data.pagination}
                            onPageChange={onPageChange}
                            onLimitChange={onLimitChange}
                        />
                    ) : null}
                </CardContent>
            </Card>

            {canViewExpiring && (
                <Card>
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                        <div>
                            <CardTitle className="flex items-center gap-2">
                                <AlertTriangle className="h-5 w-5 text-amber-500" />
                                {t('expiringStock.title')}
                            </CardTitle>
                            <CardDescription>{t('expiringStock.description')}</CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            <Label htmlFor="expiry-days">{t('expiringStock.within_days')}</Label>
                            <Select value={String(expiryDays)} onValueChange={(v) => setExpiryDays(Number(v))}>
                                <SelectTrigger id="expiry-days" className="w-28">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {[7, 14, 30, 60, 90].map((d) => (
                                        <SelectItem key={d} value={String(d)}>
                                            {d}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t('expiringStock.fields.product')}</TableHead>
                                    <TableHead>{t('expiringStock.fields.warehouse')}</TableHead>
                                    <TableHead>{t('expiringStock.fields.expiry_date')}</TableHead>
                                    <TableHead className="text-right">{t('expiringStock.fields.qty')}</TableHead>
                                    <TableHead className="text-right">{t('expiringStock.fields.days_left')}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {(expiringLots || []).length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="text-center text-muted-foreground">
                                            {t('expiringStock.empty')}
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    (expiringLots || []).map((lot) => (
                                        <TableRow key={lot.id}>
                                            <TableCell className="font-medium">{lot.product_name}</TableCell>
                                            <TableCell>{lot.warehouse_name}</TableCell>
                                            <TableCell className="font-mono text-sm">{lot.expiry_date}</TableCell>
                                            <TableCell className="text-right">{lot.quantity_on_hand}</TableCell>
                                            <TableCell className="text-right">
                                                <Badge
                                                    variant={
                                                        lot.days_until_expiry <= 7
                                                            ? 'destructive'
                                                            : lot.days_until_expiry <= 14
                                                              ? 'secondary'
                                                              : 'outline'
                                                    }
                                                >
                                                    {lot.days_until_expiry}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
