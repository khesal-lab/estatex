'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { format } from 'date-fns';
import { enUS, ar, tr, ru, de, uk } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';
import type { VisitRequest } from '@/lib/property-data';
import Link from 'next/link';
import { useAdmin } from '@/hooks/use-admin';

const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
  de: de,
  uk: uk,
};

export default function AdminVisitsPage() {
  const firestore = useFirestore();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const { isAdmin } = useAdmin();
  
  const visitsQuery = useMemo(() => {
    if (!isAdmin) return null;
    return query(collection(firestore, 'visitRequests'), orderBy('requestedAt', 'desc'));
  }, [firestore, isAdmin]);

  const { data: visits, isLoading } = useCollection<VisitRequest>(visitsQuery);

  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);

  const handleStatusChange = async (requestId: string, newStatus: VisitRequest['status']) => {
    setUpdatingStatus(requestId);
    const visitRef = doc(firestore, 'visitRequests', requestId);
    try {
      await updateDoc(visitRef, {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      toast({ title: t('visits.update_success_title') });
    } catch (error) {
      console.error('Error updating visit status:', error);
      toast({ variant: 'destructive', title: t('visits.update_error_title') });
    } finally {
      setUpdatingStatus(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('admin.visits.page_title')}</CardTitle>
        <CardDescription>{t('admin.visits.page_description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin" /></div>}
        {visits && visits.length > 0 && (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admin.visits.property_column')}</TableHead>
                  <TableHead>{t('admin.visits.requester_column')}</TableHead>
                  <TableHead>{t('admin.visits.date_column')}</TableHead>
                  <TableHead>{t('admin.visits.status_column')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visits.map((visit) => {
                  const safeDate = visit.requestedAt && typeof visit.requestedAt.toDate === 'function' 
                    ? visit.requestedAt.toDate() 
                    : (visit.requestedAt as any)?.seconds 
                      ? new Date((visit.requestedAt as any).seconds * 1000) 
                      : null;

                  return (
                    <TableRow key={visit.id}>
                      <TableCell>
                        <Link href={`/property/${visit.propertyId}`} className="font-medium hover:underline text-primary">
                          {visit.propertyTitle}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium">{visit.requesterName}</div>
                        <div className="text-sm text-muted-foreground">{visit.requesterEmail}</div>
                      </TableCell>
                      <TableCell>
                        {safeDate ? format(safeDate, 'PPP', { locale: dateLocales[language] }) : '---'}
                      </TableCell>
                      <TableCell>
                        <Select
                          value={visit.status}
                          onValueChange={(value) => handleStatusChange(visit.id, value as any)}
                          disabled={updatingStatus === visit.id}
                        >
                          <SelectTrigger className="w-[180px]">
                             {updatingStatus === visit.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <SelectValue />}
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">{t('visits.status_pending')}</SelectItem>
                            <SelectItem value="confirmed">{t('visits.status_confirmed')}</SelectItem>
                            <SelectItem value="rejected">{t('visits.status_rejected')}</SelectItem>
                            <SelectItem value="cancelled">{t('visits.status_cancelled')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {visits && visits.length === 0 && !isLoading && (
          <div className="text-center text-muted-foreground py-8">{t('admin.visits.no_visits')}</div>
        )}
      </CardContent>
    </Card>
  );
}
