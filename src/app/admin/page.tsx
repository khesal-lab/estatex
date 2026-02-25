'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import Link from 'next/link';
import { useLanguage } from '@/context/language-context';

export default function AdminDashboardPage() {
  const { t } = useLanguage();
  return (
    <div>
      <h1 className="text-3xl font-bold mb-6">{t('admin.dashboard.title')}</h1>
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
