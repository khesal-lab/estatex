'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { List, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useLanguage } from '@/context/language-context';

const editablePages = [
    { slug: 'about', titleKey: 'admin.content.pages.about' },
    { slug: 'co-construction', titleKey: 'admin.content.pages.co-construction' },
    { slug: 'pre-sale', titleKey: 'admin.content.pages.pre-sale' },
    { slug: 'special-projects', titleKey: 'admin.content.pages.special-projects' },
    { slug: 'offers', titleKey: 'admin.content.pages.offers' },
];

export default function AdminContentPage() {
  const { t } = useLanguage();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('admin.content.title')}</CardTitle>
        <CardDescription>
          {t('admin.content.description')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2">
          {editablePages.map(page => (
            <Link
              key={page.slug}
              href={`/admin/content/edit/${page.slug}`}
              className="flex items-center justify-between rounded-lg border bg-card p-4 transition-all hover:bg-muted"
            >
              <div className="flex items-center gap-4">
                <List className="h-6 w-6 text-muted-foreground" />
                <span className="font-medium">{t(page.titleKey)}</span>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
