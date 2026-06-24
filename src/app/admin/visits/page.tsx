'use client';

import { useMemo, useState } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { format } from 'date-fns';
import { enUS, ar, tr, ru, de, uk } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';
import type { VisitRequest } from '@/lib/property-data';
import Link from 'next/link';
import { useAdmin } from '@/hooks/use-admin';
import {
  DEFAULT_APPOINTMENT_DURATION_MINUTES,
  hasSchedulingConflict,
  isFinalAppointmentWithinWindow,
} from '@/lib/visit-scheduling';

const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
  de: de,
  uk: uk,
};

const statusOptions: VisitRequest['status'][] = ['requested', 'proposed', 'confirmed', 'rejected', 'cancelled'];

function toDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000);
  return value instanceof Date ? value : null;
}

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
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [finalDateById, setFinalDateById] = useState<Record<string, string>>({});
  const [finalTimeById, setFinalTimeById] = useState<Record<string, string>>({});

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

  const handleProposeTime = async (visit: VisitRequest) => {
    const dateValue = finalDateById[visit.id];
    const timeValue = finalTimeById[visit.id];
    if (!dateValue || !timeValue) {
      toast({ variant: 'destructive', title: t('visits.validation_invalid_date') });
      return;
    }

    const finalAppointment = new Date(`${dateValue}T${timeValue}:00`);
    const preferredStart = toDate(visit.preferredDateStart);
    const preferredEnd = toDate(visit.preferredDateEnd);
    if (!preferredStart || !preferredEnd || Number.isNaN(finalAppointment.getTime())) {
      toast({ variant: 'destructive', title: t('visits.validation_invalid_date') });
      return;
    }

    if (
      !isFinalAppointmentWithinWindow({
        finalAppointmentAt: finalAppointment,
        preferredDateStart: preferredStart,
        preferredDateEnd: preferredEnd,
        preferredTimeStart: visit.preferredTimeStart,
        preferredTimeEnd: visit.preferredTimeEnd,
      })
    ) {
      toast({ variant: 'destructive', title: t('visits.final_time_outside_window') });
      return;
    }

    const appointments = (visits || [])
      .filter((item) => item.id !== visit.id)
      .filter((item) => ['proposed', 'confirmed'].includes(item.status))
      .filter((item) => item.propertyId === visit.propertyId)
      .map((item) => toDate(item.finalAppointmentAt))
      .filter((value): value is Date => Boolean(value));

    if (hasSchedulingConflict(finalAppointment, appointments, DEFAULT_APPOINTMENT_DURATION_MINUTES)) {
      toast({ variant: 'destructive', title: t('visits.conflict_error_title') });
      return;
    }

    setSchedulingId(visit.id);
    try {
      await updateDoc(doc(firestore, 'visitRequests', visit.id), {
        finalAppointmentAt: finalAppointment,
        status: 'proposed',
        updatedAt: serverTimestamp(),
      });
      toast({ title: t('visits.proposal_success_title') });
    } catch (error) {
      console.error('Error scheduling visit:', error);
      toast({ variant: 'destructive', title: t('visits.update_error_title') });
    } finally {
      setSchedulingId(null);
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
          <div className="rounded-md border overflow-x-auto">
            <Table className="min-w-[1100px]">
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admin.visits.property_column')}</TableHead>
                  <TableHead>{t('admin.visits.requester_column')}</TableHead>
                  <TableHead>{t('admin.visits.window_column')}</TableHead>
                  <TableHead>{t('admin.visits.final_column')}</TableHead>
                  <TableHead>{t('admin.visits.status_column')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visits.map((visit) => {
                  const startDate = toDate(visit.preferredDateStart);
                  const endDate = toDate(visit.preferredDateEnd);
                  const finalDate = toDate(visit.finalAppointmentAt);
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
                      <TableCell className="text-sm">
                        {startDate && endDate
                          ? `${format(startDate, 'PPP', { locale: dateLocales[language] })} - ${format(endDate, 'PPP', { locale: dateLocales[language] })}`
                          : '---'}
                        <div className="text-muted-foreground">
                          {visit.preferredTimeStart} - {visit.preferredTimeEnd} ({visit.timezone || 'UTC'})
                        </div>
                        <div className="mt-2 flex gap-2">
                          <Input
                            type="date"
                            value={finalDateById[visit.id] || ''}
                            onChange={(e) => setFinalDateById((prev) => ({ ...prev, [visit.id]: e.target.value }))}
                          />
                          <Input
                            type="time"
                            value={finalTimeById[visit.id] || ''}
                            onChange={(e) => setFinalTimeById((prev) => ({ ...prev, [visit.id]: e.target.value }))}
                          />
                        </div>
                        <Button
                          size="sm"
                          className="mt-2"
                          onClick={() => handleProposeTime(visit)}
                          disabled={schedulingId === visit.id}
                        >
                          {schedulingId === visit.id ? <Loader2 className="h-4 w-4 animate-spin" /> : t('visits.propose_time_button')}
                        </Button>
                      </TableCell>
                      <TableCell>
                        {finalDate ? (
                          <div className="text-sm">
                            {format(finalDate, 'PPP p', { locale: dateLocales[language] })}
                            <div className="text-muted-foreground">{visit.timezone || 'UTC'}</div>
                          </div>
                        ) : (
                          '---'
                        )}
                      </TableCell>
                      <TableCell>
                        <Select
                          value={visit.status}
                          onValueChange={(value) => handleStatusChange(visit.id, value as VisitRequest['status'])}
                          disabled={updatingStatus === visit.id}
                        >
                          <SelectTrigger className="w-[180px]">
                            {updatingStatus === visit.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <SelectValue />}
                          </SelectTrigger>
                          <SelectContent>
                            {statusOptions.map((status) => (
                              <SelectItem key={status} value={status}>
                                {t(`visits.status_${status}`)}
                              </SelectItem>
                            ))}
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
