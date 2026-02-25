'use client';

import { useMemo } from 'react';
import { useUser, useFirestore } from '@/firebase/provider';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where, or } from 'firebase/firestore';
import Link from 'next/link';
import { Loader2, Calendar, ChevronLeft } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/context/language-context';
import { format } from 'date-fns';
import { enUS, ar, tr, ru } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';
import type { VisitRequest } from '@/lib/property-data';

const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
};

export default function UserVisitsPage() {
  const { user } = useUser();
  const firestore = useFirestore();
  const { t, language } = useLanguage();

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

  return (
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
                    <TableHead>{t('profile.visits_table_property')}</TableHead>
                    <TableHead>{t('profile.visits_table_date')}</TableHead>
                    <TableHead>{t('profile.visits_table_status')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visits.map((visit) => (
                    <TableRow key={visit.id}>
                      <TableCell>
                        <Link href={`/property/${visit.propertyId}`} className="font-medium hover:underline text-primary">
                          {visit.propertyTitle}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {format(visit.requestedAt.toDate(), 'PPP', { locale: dateLocales[language] })}
                      </TableCell>
                      <TableCell>
                        <Badge variant={visit.status === 'pending' ? 'default' : (visit.status === 'confirmed' ? 'secondary' : 'destructive')}>
                          {t(`visits.status_${visit.status}`)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
