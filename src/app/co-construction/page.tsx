'use client';

import { Handshake, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/context/language-context';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { useMemo } from 'react';

type ContentData = {
    title: { [key: string]: string };
    body: { [key:string]: string };
};

export default function CoConstructionPage() {
  const { language, t } = useLanguage();
  const firestore = useFirestore();

  const contentRef = useMemo(() => doc(firestore, 'content', 'co-construction'), [firestore]);
  const { data: content, isLoading } = useDoc<ContentData>(contentRef);

  const title = content?.title[language] || content?.title['fa'] || t('co_construction.page_title');
  const body = content?.body[language] || content?.body['fa'] || t('co_construction.card_description');

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4">
      <div className="flex items-center gap-4 mb-8">
        <Handshake className="h-10 w-10 text-primary" />
        <h1 className="text-3xl font-bold text-primary/90">{title}</h1>
      </div>

       {isLoading ? (
            <div className="flex justify-center items-center h-48">
                <Loader2 className="h-8 w-8 animate-spin" />
            </div>
        ) : (
            <Card>
                <CardHeader>
                <CardTitle>{t('co_construction.card_title')}</CardTitle>
                </CardHeader>
                <CardContent>
                <p className="text-muted-foreground whitespace-pre-wrap">
                    {body}
                </p>
                </CardContent>
            </Card>
        )}
    </div>
  );
}
