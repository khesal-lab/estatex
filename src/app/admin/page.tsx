'use client';

import { useMemo } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore } from '@/firebase/provider';
import { collection, query, where } from 'firebase/firestore';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { BadgeCheck, CalendarClock, Ticket, Users, House, AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/context/language-context';
import { useAdmin } from '@/hooks/use-admin';
import type { Property, VisitRequest, User } from '@/lib/property-data';

type SupportTicket = {
  id: string;
  status: 'open' | 'closed';
};

type MetricCardProps = {
  title: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
};

function toDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (typeof value?.seconds === 'number') return new Date(value.seconds * 1000);
  return value instanceof Date ? value : null;
}

function MetricCard({ title, value, icon: Icon }: MetricCardProps) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-6">
        <div>
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="text-3xl font-bold mt-1">{value}</p>
        </div>
        <div className="rounded-full bg-primary/10 p-3">
          <Icon className="h-5 w-5 text-primary" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminDashboardPage() {
  const { t } = useLanguage();
  const firestore = useFirestore();
  const { isAdmin } = useAdmin();
  const now = new Date();

  const propertiesRef = useMemo(() => {
    if (!isAdmin) return null;
    return collection(firestore, 'properties');
  }, [firestore, isAdmin]);

  const usersRef = useMemo(() => {
    if (!isAdmin) return null;
    return collection(firestore, 'users');
  }, [firestore, isAdmin]);

  const ticketsRef = useMemo(() => {
    if (!isAdmin) return null;
    return query(collection(firestore, 'supportTickets'), where('status', '==', 'open'));
  }, [firestore, isAdmin]);

  const openVisitsRef = useMemo(() => {
    if (!isAdmin) return null;
    return query(collection(firestore, 'visitRequests'), where('status', 'in', ['requested', 'proposed', 'confirmed']));
  }, [firestore, isAdmin]);

  const paidSubscriptionsRef = useMemo(() => {
    if (!isAdmin) return null;
    return query(collection(firestore, 'users'), where('billing.planId', 'in', ['starter', 'pro']));
  }, [firestore, isAdmin]);

  const { data: properties } = useCollection<Property>(propertiesRef);
  const { data: users } = useCollection<User>(usersRef);
  const { data: openTickets } = useCollection<SupportTicket>(ticketsRef);
  const { data: openVisits } = useCollection<VisitRequest>(openVisitsRef);
  const { data: purchasedSubscriptions } = useCollection<User>(paidSubscriptionsRef);

  const { activeListings, expiredListings } = useMemo(() => {
    const published = (properties || []).filter((property) => property.status === 'published');
    const expired = published.filter((property) => {
      const expiresAt = toDate(property.billingMeta?.expiresAt);
      return expiresAt ? expiresAt <= now : false;
    }).length;
    return {
      activeListings: Math.max(0, published.length - expired),
      expiredListings: expired,
    };
  }, [properties, now]);

  return (
    <div>
      <h1 className="text-3xl font-bold mb-6">{t('admin.dashboard.title')}</h1>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 mb-6">
        <MetricCard title={t('admin.dashboard.stats.active_listings')} value={activeListings} icon={House} />
        <MetricCard title={t('admin.dashboard.stats.expired_listings')} value={expiredListings} icon={AlertTriangle} />
        <MetricCard title={t('admin.dashboard.stats.users')} value={users?.length || 0} icon={Users} />
        <MetricCard title={t('admin.dashboard.stats.open_tickets')} value={openTickets?.length || 0} icon={Ticket} />
        <MetricCard title={t('admin.dashboard.stats.open_visits')} value={openVisits?.length || 0} icon={CalendarClock} />
        <MetricCard title={t('admin.dashboard.stats.purchased_subscriptions')} value={purchasedSubscriptions?.length || 0} icon={BadgeCheck} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('admin.dashboard.welcome')}</CardTitle>
          <CardDescription>
            {t('admin.dashboard.description')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p>
            {t('admin.dashboard.instruction')}
          </p>
          <p className='mt-4'>
            {t('admin.dashboard.go_to_site')} <Link href="/" className="text-primary underline">{t('nav.home')}</Link>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
