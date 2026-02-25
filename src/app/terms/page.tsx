'use client';

import { FileText, UserCheck, Home, Copyright, AlertTriangle, RefreshCw, Scale } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/context/language-context';

export default function TermsPage() {
  const { t } = useLanguage();

  const sections = [
    {
      title: t('terms.intro_title'),
      text: t('terms.intro_text'),
      icon: Scale,
    },
    {
      title: t('terms.user_title'),
      text: t('terms.user_text'),
      icon: UserCheck,
    },
    {
      title: t('terms.listings_title'),
      text: t('terms.listings_text'),
      icon: Home,
    },
    {
      title: t('terms.ip_title'),
      text: t('terms.ip_text'),
      icon: Copyright,
    },
    {
      title: t('terms.liability_title'),
      text: t('terms.liability_text'),
      icon: AlertTriangle,
    },
    {
      title: t('terms.changes_title'),
      text: t('terms.changes_text'),
      icon: RefreshCw,
    },
  ];

  return (
    <div className="container mx-auto max-w-4xl py-8 px-4">
      <div className="flex flex-col items-center text-center mb-10">
        <div className="bg-primary/10 p-4 rounded-full mb-4">
          <FileText className="h-12 w-12 text-primary" />
        </div>
        <h1 className="text-4xl font-bold text-primary/90 mb-2">{t('terms.page_title')}</h1>
        <p className="text-muted-foreground text-sm italic">{t('terms.last_updated')}</p>
      </div>

      <div className="grid gap-6">
        {sections.map((section, index) => (
          <Card key={index} className="border-none shadow-md hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center gap-4 pb-2">
              <div className="bg-primary/5 p-2 rounded-lg">
                <section.icon className="h-6 w-6 text-primary" />
              </div>
              <CardTitle className="text-xl">{section.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground leading-relaxed">
                {section.text}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-12 p-6 bg-muted/30 rounded-2xl border border-dashed text-center">
        <p className="text-sm text-muted-foreground max-w-2xl mx-auto">
          {t('terms.intro_text')}
        </p>
      </div>
    </div>
  );
}
