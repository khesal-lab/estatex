'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/language-context';
import { formatDistanceToNow } from 'date-fns';
import { enUS, ar, tr, ru, de, uk } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';
import { useAdmin } from '@/hooks/use-admin';

type SupportTicket = {
  id: string;
  userEmail: string;
  userDisplayName: string;
  subject: string;
  status: 'open' | 'closed';
  lastUpdatedAt: any;
};

const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
  de: de,
  uk: uk,
};

export default function AdminSupportPage() {
  const firestore = useFirestore();
  const { t, language } = useLanguage();
  const { isAdmin } = useAdmin();

  const ticketsRef = useMemo(() => {
    if (!isAdmin) return null;
    return query(collection(firestore, 'supportTickets'), orderBy('lastUpdatedAt', 'desc'));
  }, [firestore, isAdmin]);

  const { data: tickets, isLoading } = useCollection<SupportTicket>(ticketsRef);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('admin.support.page_title')}</CardTitle>
        <CardDescription>{t('admin.support.page_description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin" /></div>}
        {tickets && tickets.length > 0 && (
          <div className="rounded-md border">
            <Table className="min-w-[860px]">
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admin.support.user_column')}</TableHead>
                  <TableHead>{t('admin.support.subject_column')}</TableHead>
                  <TableHead>{t('admin.support.status_column')}</TableHead>
                  <TableHead>{t('admin.support.last_updated_column')}</TableHead>
                  <TableHead className="text-right">{t('admin.support.actions_column')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tickets.map((ticket) => {
                  const safeDate = ticket.lastUpdatedAt && typeof ticket.lastUpdatedAt.toDate === 'function' 
                    ? ticket.lastUpdatedAt.toDate() 
                    : (ticket.lastUpdatedAt as any)?.seconds 
                      ? new Date((ticket.lastUpdatedAt as any).seconds * 1000) 
                      : null;

                  return (
                    <TableRow key={ticket.id}>
                      <TableCell>
                        <div className="font-medium">{ticket.userDisplayName}</div>
                        <div className="text-sm text-muted-foreground">{ticket.userEmail}</div>
                      </TableCell>
                      <TableCell>{ticket.subject}</TableCell>
                      <TableCell>
                        <Badge variant={ticket.status === 'open' ? 'destructive' : 'secondary'}>
                          {t(`support.status_${ticket.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {safeDate ? formatDistanceToNow(safeDate, { addSuffix: true, locale: dateLocales[language] }) : '---'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/admin/support/${ticket.id}`}>{t('admin.support.view_ticket_button')}</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {tickets && tickets.length === 0 && !isLoading && (
          <div className="text-center text-muted-foreground py-8">{t('admin.support.no_tickets')}</div>
        )}
      </CardContent>
    </Card>
  );
}
