'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { Loader2, CheckCircle, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLanguage } from '@/context/language-context';
import type { VoucherCode } from '@/lib/property-data';
import CreateVoucherForm from '@/components/admin/create-voucher-form';

export default function AdminVouchersPage() {
  const firestore = useFirestore();
  const { t } = useLanguage();
  
  const vouchersRef = useMemo(() => query(collection(firestore, 'voucherCodes'), orderBy('createdAt', 'desc')), [firestore]);
  const { data: vouchers, isLoading, refetch } = useCollection<VoucherCode>(vouchersRef);

  return (
    <div className="space-y-6">
        <CreateVoucherForm onVoucherCreated={refetch} />
        <Card>
        <CardHeader>
            <CardTitle>{t('admin.vouchers.list_title')}</CardTitle>
            <CardDescription>{t('admin.vouchers.list_desc')}</CardDescription>
        </CardHeader>
        <CardContent>
            {isLoading && <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin" /></div>}
            {vouchers && vouchers.length > 0 && (
            <div className="rounded-md border">
                <Table className="min-w-[700px]">
                <TableHeader>
                    <TableRow>
                    <TableHead>{t('admin.vouchers.code')}</TableHead>
                    <TableHead>{t('admin.vouchers.credits')}</TableHead>
                    <TableHead>{t('admin.vouchers.status')}</TableHead>
                    <TableHead>{t('admin.vouchers.used_by')}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {vouchers.map((voucher) => (
                    <TableRow key={voucher.id}>
                        <TableCell className="font-mono break-all">{voucher.id}</TableCell>
                        <TableCell>{voucher.credits}</TableCell>
                        <TableCell>
                            {voucher.isUsed ? (
                                <span className='flex items-center gap-2 text-destructive'><XCircle className='h-4 w-4'/>{t('admin.vouchers.status_used')}</span>
                            ) : (
                                <span className='flex items-center gap-2 text-green-600'><CheckCircle className='h-4 w-4'/>{t('admin.vouchers.status_available')}</span>
                            )}
                        </TableCell>
                         <TableCell className="font-mono text-xs break-all">{voucher.usedBy || '---'}</TableCell>
                    </TableRow>
                    ))}
                </TableBody>
                </Table>
            </div>
            )}
            {vouchers && vouchers.length === 0 && !isLoading && (
            <div className="text-center text-muted-foreground py-8">{t('admin.vouchers.no_vouchers')}</div>
            )}
        </CardContent>
        </Card>
    </div>
  );
}
