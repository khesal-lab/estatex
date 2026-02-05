'use client';

import { Star } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/context/language-context';

export default function OffersPage() {
  const { t } = useLanguage();

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <div className="flex items-center gap-4 mb-8">
        <Star className="h-10 w-10 text-primary" />
        <h1 className="text-3xl font-bold text-primary/90">{t('offers.page_title')}</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('offers.card_title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            {t('offers.card_description')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
