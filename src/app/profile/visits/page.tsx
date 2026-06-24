'use client';

import { useMemo, useState } from 'react';
import { useUser, useFirestore } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, or, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import Link from 'next/link';
import { Loader2, Calendar, ChevronLeft, X } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/language-context';
import { format } from 'date-fns';
import { enUS, ar, tr, ru, de, uk } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';
import type { VisitRequest } from '@/lib/property-data';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from '@/hooks/use-toast';


const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
  de: de,
  uk: uk,
};

type StatusVariant = 'default' | 'secondary' | 'destructive' | 'outline';

const statusVariants: Record<VisitRequest['status'], StatusVariant> = {
  requested: 'default',
  proposed: 'secondary',
  confirmed: 'secondary',
  rejected: 'destructive',
  cancelled: 'outline',
};

function toDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000);
  return value instanceof Date ? value : null;
}

export default function UserVisitsPage() {
  const { user } = useUser();
  const firestore = useFirestore();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  const [requestToCancel, setRequestToCancel] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);


  const visitsQuery = useMemo(() => {
    if (!user?.uid) return null;
    return query(
      collection(firestore, 'visitRequests'),
      or(
        where('requesterId', '==', user.uid),
        where('propertyOwnerId', '==', user.uid)
      )
    );
  }, [user, firestore]);

  const { data: visits, isLoading } = useCollection<VisitRequest>(visitsQuery);
  
  const openCancelDialog = (requestId: string) => {
    setRequestToCancel(requestId);
    setIsCancelDialogOpen(true);
  };
  
  const handleCancelRequest = async () => {
    if (!requestToCancel) return;
    setIsCancelling(true);
    const visitRef = doc(firestore, 'visitRequests', requestToCancel);
    try {
      await updateDoc(visitRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      toast({ title: t('visits.cancel_success_title') });
    } catch (error) {
      console.error('Error cancelling visit request:', error);
      toast({ variant: 'destructive', title: t('visits.cancel_error_title') });
    } finally {
      setIsCancelling(false);
      setIsCancelDialogOpen(false);
      setRequestToCancel(null);
    }
  };

  return (
    <>
    <div className="container mx-auto max-w-4xl py-8 px-4">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold text-primary/80">{t('profile.visits_page_title')}</h1>
        <Button asChild variant="outline">
          <Link href="/profile">
            <ChevronLeft className="ms-2 h-4 w-4" />
            {t('profile.back_to_profile')}
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('profile.visits_page_title')}</CardTitle>
          <CardDescription>{t('profile.visits_page_description')}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>}
          
          {!isLoading && (!visits || visits.length === 0) && (
            <div className="text-center py-12 text-muted-foreground flex flex-col items-center gap-4">
              <Calendar className="h-16 w-16" />
              <p>{t('profile.visits_no_requests')}</p>
            </div>
          )}

          {visits && visits.length > 0 && (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">{t('profile.visits_table_property')}</TableHead>
                    <TableHead className="text-right">{t('profile.visits_table_date')}</TableHead>
                    <TableHead className="text-right">{t('profile.visits_table_status')}</TableHead>
                    <TableHead className="text-right">{t('profile.visits_table_actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visits.map((visit) => {
                    const safeDate = toDate(visit.requestedAt);
                    const preferredStart = toDate(visit.preferredDateStart);
                    const preferredEnd = toDate(visit.preferredDateEnd);
                    const finalAppointment = toDate(visit.finalAppointmentAt);

                    return (
                      <TableRow key={visit.id}>
                        <TableCell className="text-right">
                          <Link href={`/property/${visit.propertyId}`} className="font-medium hover:underline text-primary">
                            {visit.propertyTitle}
                          </Link>
                        </TableCell>
                        <TableCell className="text-right">
                          <div>{safeDate ? format(safeDate, 'PPP', { locale: dateLocales[language] }) : '---'}</div>
                          {preferredStart && preferredEnd && (
                            <div className="text-xs text-muted-foreground mt-1">
                              {format(preferredStart, 'PPP', { locale: dateLocales[language] })} - {format(preferredEnd, 'PPP', { locale: dateLocales[language] })}
                              <br />
                              {visit.preferredTimeStart} - {visit.preferredTimeEnd} ({visit.timezone || 'UTC'})
                            </div>
                          )}
                          {finalAppointment && (
                            <div className="text-xs text-primary mt-1">
                              {t('visits.final_appointment_label')}: {format(finalAppointment, 'PPP p', { locale: dateLocales[language] })}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant={statusVariants[visit.status]}>
                            {t(`visits.status_${visit.status}`)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          {user?.uid === visit.requesterId && ['requested', 'proposed', 'confirmed'].includes(visit.status) && (
                             <Button variant="ghost" size="sm" onClick={() => openCancelDialog(visit.id)}>
                                <X className="h-4 w-4 mr-1" />
                                {t('profile.visits_cancel_button')}
                              </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>

    <AlertDialog open={isCancelDialogOpen} onOpenChange={setIsCancelDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>{t('visits.cancel_dialog_title')}</AlertDialogTitle>
                <AlertDialogDescription>
                    {t('visits.cancel_dialog_desc')}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
                <AlertDialogAction onClick={handleCancelRequest} disabled={isCancelling}>
                    {isCancelling && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t('profile.visits_cancel_button')}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
