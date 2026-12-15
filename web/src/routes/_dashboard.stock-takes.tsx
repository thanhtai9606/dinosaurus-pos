import { createFileRoute, Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useServerListState } from '@/hooks/use-server-list-state'
import { LIST_SCOPES } from '@/stores/list-scopes'
import { useStockTakesQuery, usePostStockTakeMutation, useCreateStockTakeMutation } from '@/lib/api/query/stockOps'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { ListPagination } from '@/components/pagination'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { getApiErrorMessage } from '@/lib/api/errorMessage'

export const Route = createFileRoute('/_dashboard/stock-takes')({
    component: StockTakesRouteShell,
})

function StockTakesRouteShell() {
    const pathname = useRouterState({ select: (s) => s.location.pathname })
    const normalized = pathname.replace(/\/$/, '') || '/'
    if (normalized.startsWith('/stock-takes/')) {
        return <Outlet />
    }
    return <StockTakesPage />
}

function StockTakesPage() {
    const { t } = useTranslation()
    const { page, limit, onPageChange, onLimitChange } = useServerListState({
        scope: LIST_SCOPES.stockTakes,
        limit: 20,
    })
    const { data, isFetching, refetch } = useStockTakesQuery({ page, limit })
    const { isAllowed: canCreate } = useCreateStockTakeMutation()
    const post = usePostStockTakeMutation()
    const rows = data?.stock_takes ?? []

    return (
        <div className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">{t('stockTakes.title')}</h1>
                    <p className="text-sm text-muted-foreground">{t('stockTakes.hint')}</p>
                </div>
                {canCreate && (
                    <Button asChild>
                        <Link to="/stock-takes/new">
                            <Plus className="mr-2 h-4 w-4" />
                            {t('stockTakes.new')}
                        </Link>
                    </Button>
                )}
            </div>
            <Card>
                <CardContent className="pt-4">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('stockTakes.doc_no')}</TableHead>
                                <TableHead>{t('stockTakes.warehouse')}</TableHead>
                                <TableHead>{t('stockTakes.status_column')}</TableHead>
                                <TableHead className="text-right">{t('common.actions', 'Actions')}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                                        {t('stockOps.list_empty')}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                rows.map((r) => (
                                    <TableRow key={r.id}>
                                        <TableCell>
                                            <Link
                                                to="/stock-takes/$stockTakeId"
                                                params={{ stockTakeId: r.id }}
                                                className="font-mono text-sm font-medium text-primary hover:underline"
                                            >
                                                {r.doc_no}
                                            </Link>
                                        </TableCell>
                                        <TableCell>{r.warehouse_name}</TableCell>
                                        <TableCell>
                                            <Badge variant="secondary">
                                                {t(`stockTakes.status.${r.status}`, r.status)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="space-x-2 text-right">
                                            {(r.status === 'draft' || r.status === 'counting') && (
                                                <Button size="sm" variant="ghost" asChild>
                                                    <Link to="/stock-takes/$stockTakeId" params={{ stockTakeId: r.id }}>
                                                        {t('stockTakes.continue')}
                                                    </Link>
                                                </Button>
                                            )}
                                            {(r.status === 'draft' || r.status === 'counting') && post.isAllowed && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={post.isPending}
                                                    onClick={async () => {
                                                        try {
                                                            await post.mutateAsync(r.id)
                                                            refetch()
                                                        } catch (err: unknown) {
                                                            toast.error(
                                                                getApiErrorMessage(err, t('stockTakes.post_failed')),
                                                            )
                                                        }
                                                    }}
                                                >
                                                    {t('stockTakes.post')}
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