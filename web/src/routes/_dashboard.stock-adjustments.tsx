import { createFileRoute, Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useServerListState } from '@/hooks/use-server-list-state'
import { LIST_SCOPES } from '@/stores/list-scopes'
import {
    useStockAdjustmentsQuery,
    useCompleteAdjustmentMutation,
    useCreateAdjustmentMutation,
} from '@/lib/api/query/stockOps'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { ListPagination } from '@/components/pagination'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api/errorMessage'

export const Route = createFileRoute('/_dashboard/stock-adjustments')({
    component: StockAdjustmentsRouteShell,
})

function StockAdjustmentsRouteShell() {
    const pathname = useRouterState({ select: (s) => s.location.pathname })
    const normalized = pathname.replace(/\/$/, '') || '/'
    if (normalized.startsWith('/stock-adjustments/')) {
        return <Outlet />
    }
    return <StockAdjustmentsPage />
}

function StockAdjustmentsPage() {
    const { t } = useTranslation()
    const { page, limit, onPageChange, onLimitChange } = useServerListState({
        scope: LIST_SCOPES.stockAdjustments,
        limit: 20,
    })
    const { data, isFetching, refetch } = useStockAdjustmentsQuery({ page, limit })
    const { isAllowed: canCreate } = useCreateAdjustmentMutation()
    const complete = useCompleteAdjustmentMutation()
    const rows = data?.adjustments ?? []

    return (
        <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-2xl font-bold tracking-tight">{t('stockAdjustments.title')}</h1>
                {canCreate && (
                    <Button asChild>
                        <Link to="/stock-adjustments/new">
                            <Plus className="mr-2 h-4 w-4" />
                            {t('stockAdjustments.new')}
                        </Link>
                    </Button>
                )}
            </div>
            <Card>
                <CardContent className="pt-4">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('stockAdjustments.doc_no')}</TableHead>
                                <TableHead>{t('stockAdjustments.warehouse')}</TableHead>
                                <TableHead>{t('stockAdjustments.reason')}</TableHead>
                                <TableHead>{t('stockAdjustments.status_column')}</TableHead>
                                <TableHead className="text-right">{t('common.actions', 'Actions')}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                                        {t('stockOps.list_empty')}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                rows.map((r) => (
                                    <TableRow key={r.id}>
                                        <TableCell className="font-mono text-sm">{r.doc_no}</TableCell>
                                        <TableCell>{r.warehouse_name}</TableCell>
                                        <TableCell>{t(`stockAdjustments.reasons.${r.reason}`, r.reason)}</TableCell>
                                        <TableCell>
                                            <Badge variant="secondary">
                                                {t(`stockAdjustments.status.${r.status}`, r.status)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {r.status === 'draft' && complete.isAllowed && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={complete.isPending}
                                                    onClick={async () => {
                                                        try {
                                                            await complete.mutateAsync(r.id)
                                                            refetch()
                                                        } catch (err: unknown) {
                                                            toast.error(
                                                                getApiErrorMessage(err, t('stockAdjustments.complete_failed')),
                                                            )
                                                        }
                                                    }}
                                                >
                                                    {t('stockAdjustments.complete')}
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                    <ListPagination
                        pagination={data?.pagination}
                        onPageChange={onPageChange}
                        onLimitChange={onLimitChange}
                        isFetching={isFetching}
                    />
                </CardContent>
            </Card>
        </div>
    )
}