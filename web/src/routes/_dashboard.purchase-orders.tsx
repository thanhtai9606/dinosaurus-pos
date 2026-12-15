import { createFileRoute, Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useServerListState } from '@/hooks/use-server-list-state'
import { LIST_SCOPES } from '@/stores/list-scopes'
import {
    usePurchaseOrdersListQuery,
    useConfirmPOMutation,
    useCreateReceiptFromPOMutation,
    useCreatePurchaseOrderMutation,
} from '@/lib/api/query/purchaseOrders'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ListPagination } from '@/components/pagination'
import { Plus } from 'lucide-react'

export const Route = createFileRoute('/_dashboard/purchase-orders')({
    component: PurchaseOrdersRouteShell,
})

function PurchaseOrdersRouteShell() {
    const pathname = useRouterState({ select: (s) => s.location.pathname })
    const normalized = pathname.replace(/\/$/, '') || '/'
    if (normalized.endsWith('/purchase-orders/new')) {
        return <Outlet />
    }
    return <PurchaseOrdersPage />
}

function PurchaseOrdersPage() {
    const { t } = useTranslation()
    const { page, limit, onPageChange, onLimitChange } = useServerListState({
        scope: LIST_SCOPES.purchaseOrders,
        limit: 15,
    })
    const { data, isFetching } = usePurchaseOrdersListQuery({ page, limit })
    const { isAllowed: canCreate } = useCreatePurchaseOrderMutation()
    const confirmMut = useConfirmPOMutation()
    const receiptMut = useCreateReceiptFromPOMutation()

    return (
        <div className="space-y-4 p-4">
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>{t('purchaseOrders.title')}</CardTitle>
                    {canCreate && (
                        <Button asChild>
                            <Link to="/purchase-orders/new">
                                <Plus className="mr-2 h-4 w-4" />
                                {t('purchaseOrders.actions.create')}
                            </Link>
                        </Button>
                    )}
                </CardHeader>
                <CardContent className="space-y-4">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('purchaseOrders.fields.po_no')}</TableHead>
                                <TableHead>{t('purchaseOrders.fields.supplier')}</TableHead>
                                <TableHead>{t('purchaseOrders.fields.status')}</TableHead>
                                <TableHead className="text-right">{t('common.actions')}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(data?.orders || []).map((po) => (
                                <TableRow key={po.id}>
                                    <TableCell className="font-mono text-sm">{po.po_no}</TableCell>
                                    <TableCell>{po.supplier_name || '—'}</TableCell>
                                    <TableCell>
                                        <Badge variant="secondary">
                                            {t(`purchaseOrders.status.${po.status}`, po.status)}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="space-x-2 text-right">
                                        {po.status === 'draft' && confirmMut.isAllowed && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={confirmMut.isPending}
                                                onClick={() => confirmMut.mutate(po.id)}
                                            >
                                                {t('purchaseOrders.actions.confirm')}
                                            </Button>
                                        )}
                                        {po.status === 'confirmed' && receiptMut.isAllowed && (
                                            <Button
                                                size="sm"
                                                disabled={receiptMut.isPending}
                                                onClick={() => receiptMut.mutate(po.id)}
                                            >
                                                {t('purchaseOrders.actions.create_receipt')}
                                            </Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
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