import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { StockOpsLine } from '@/lib/stock-ops/opsLines'

type Props = {
    lines: StockOpsLine[]
    readOnly?: boolean
    quantityLabel: string
    quantityHint?: string
    allowNegative?: boolean
    t: (key: string, fallback?: string) => string
    onSetQuantity: (productId: string, quantity: number) => void
    onRemove: (productId: string) => void
}

export function StockOpsLinesTable({
    lines,
    readOnly,
    quantityLabel,
    quantityHint,
    allowNegative,
    t,
    onSetQuantity,
    onRemove,
}: Props) {
    return (
        <ScrollArea className="max-h-[min(50vh,420px)] rounded-md border">
            <Table>
                <TableHeader className="sticky top-0 z-10 bg-background">
                    <TableRow>
                        <TableHead className="w-12 text-center">#</TableHead>
                        <TableHead className="w-32">{t('retailPos.table.barcode')}</TableHead>
                        <TableHead>{t('products.table.name')}</TableHead>
                        <TableHead className="w-36 text-right" title={quantityHint}>
                            {quantityLabel}
                        </TableHead>
                        {!readOnly && <TableHead className="w-12" />}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {lines.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={readOnly ? 4 : 5} className="h-24 text-center text-muted-foreground">
                                {t('stockOps.empty_lines')}
                            </TableCell>
                        </TableRow>
                    ) : (
                        lines.map((line, index) => {
                            const id = line.product.id!
                            const code = line.product.barcode || line.product.sku || '—'
                            return (
                                <TableRow key={id}>
                                    <TableCell className="text-center text-muted-foreground">{index + 1}</TableCell>
                                    <TableCell className="font-mono text-xs">{code}</TableCell>
                                    <TableCell className="font-medium">{line.product.name}</TableCell>
                                    <TableCell className="text-right">
                                        {readOnly ? (
                                            line.quantity
                                        ) : (
                                            <Input
                                                type="number"
                                                className="ml-auto h-8 w-28 text-right"
                                                step={allowNegative ? 1 : 1}
                                                min={allowNegative ? undefined : 1}
                                                value={line.quantity}
                                                onChange={(e) => onSetQuantity(id, Number(e.target.value))}
                                            />
                                        )}
                                    </TableCell>
                                    {!readOnly && (
                                        <TableCell>
                                            <Button type="button" variant="ghost" size="icon" onClick={() => onRemove(id)}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </TableCell>
                                    )}
                                </TableRow>
                            )
                        })
                    )}
                </TableBody>
            </Table>
        </ScrollArea>
    )
}