'use client';

import Image from 'next/image';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import placeholderData from '@/lib/placeholder-images.json';
import { Building, Info, Loader2 } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { useMemo } from 'react';

type ContentData = {
    title: { [key: string]: string };
    body: { [key:string]: string };
};

export default function AboutPage() {
  const { agencies } = placeholderData;
  const { language, t } = useLanguage();
  const firestore = useFirestore();

  const contentRef = useMemo(() => doc(firestore, 'content', 'about'), [firestore]);
  const { data: content, isLoading } = useDoc<ContentData>(contentRef);

  const title = content?.title[language] || content?.title['fa'] || t('about.page_title');
  const body = content?.body[language] || content?.body['fa'] || t('about.company_description');

  return (
    <div className="container mx-auto max-w-4xl py-8 px-4">
      <h1 className="text-3xl font-bold mb-6 text-center text-primary/80 flex items-center justify-center gap-2">
        <Info className="h-8 w-8" />
        {title}
      </h1>
      
      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-8 w-8 animate-spin"/></div>
      ) : (
        <Card className="mb-8">
            <CardHeader>
            <CardTitle>{t('about.company_title')}</CardTitle>
            </CardHeader>
            <CardContent>
            <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
                {body}
            </p>
            </CardContent>
        </Card>
      )}

      <div className="mt-12">
        <h2 className="text-2xl font-bold mb-6 text-center text-primary/80 flex items-center justify-center gap-2">
            <Building className="h-7 w-7" />
            {t('about.partners_title')}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 items-center">
            {agencies.map(agency => (
                <div key={agency.id} className="p-4 bg-card rounded-lg flex justify-center items-center h-24 shadow-sm hover:shadow-md transition-shadow">
                    <div className="relative w-full h-full">
                         <Image 
                            src={agency.logoUrl}
                            alt={agency.name}
                            fill
                            sizes="150px"
                            className="object-contain"
                        />
                    </div>
                </div>
            ))}
        </div>
      </div>
    </div>
  );
}
