import { createFileRoute, Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useServerListState } from '@/hooks/use-server-list-state'
import { LIST_SCOPES } from '@/stores/list-scopes'
import {
    useStockTransfersQuery,
    useCompleteTransferMutation,
    useCreateTransferMutation,
} from '@/lib/api/query/stockOps'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { ListPagination } from '@/components/pagination'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api/errorMessage'

export const Route = createFileRoute('/_dashboard/stock-transfers')({
    component: StockTransfersRouteShell,
})

function StockTransfersRouteShell() {
    const pathname = useRouterState({ select: (s) => s.location.pathname })
    const normalized = pathname.replace(/\/$/, '') || '/'
    if (normalized.startsWith('/stock-transfers/')) {
        return <Outlet />
    }
    return <StockTransfersPage />
}

function StockTransfersPage() {
    const { t } = useTranslation()
    const { page, limit, onPageChange, onLimitChange } = useServerListState({
        scope: LIST_SCOPES.stockTransfers,
        limit: 20,
    })
    const { data, isFetching, refetch } = useStockTransfersQuery({ page, limit })
    const { isAllowed: canCreate } = useCreateTransferMutation()
    const complete = useCompleteTransferMutation()
    const rows = data?.transfers ?? []

    return (
        <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">{t('stockTransfers.title')}</h1>
                    <p className="text-sm text-muted-foreground">{t('stockTransfers.hint')}</p>
                </div>
                {canCreate && (
                    <Button asChild>
                        <Link to="/stock-transfers/new">
                            <Plus className="mr-2 h-4 w-4" />
                            {t('stockTransfers.new')}
                        </Link>
                    </Button>
                )}
            </div>
            <Card>
                <CardContent className="pt-4">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('stockTransfers.doc_no')}</TableHead>
                                <TableHead>{t('stockTransfers.from')}</TableHead>
                                <TableHead>{t('stockTransfers.to')}</TableHead>
                                <TableHead>{t('stockTransfers.status_column')}</TableHead>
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
                                        <TableCell>{r.from_warehouse_name}</TableCell>
                                        <TableCell>{r.to_warehouse_name}</TableCell>
                                        <TableCell>
                                            <Badge variant="secondary">
                                                {t(`stockTransfers.status.${r.status}`, r.status)}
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
                                                                getApiErrorMessage(err, t('stockTransfers.complete_failed')),
                                                            )
                                                        }
                                                    }}
                                                >
                                                    {t('stockTransfers.complete')}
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