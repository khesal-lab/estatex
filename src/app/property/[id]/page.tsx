'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useFirestore } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import { doc } from 'firebase/firestore';
import Image from 'next/image';
import { Loader2, MessageSquare, Send, Sparkles } from 'lucide-react';
import { Property } from '@/lib/property-data';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { propertyChat, PropertyChatInput } from '@/ai/flows/property-chat';

type Message = {
    role: 'user' | 'assistant';
    content: string;
};

function PropertyChat({ property }: { property: Property }) {
    const { language, t } = useLanguage();
    const [messages, setMessages] = useState<Message[]>([]);
    const [query, setQuery] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleChatSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!query.trim() || isLoading) return;

        const userMessage: Message = { role: 'user', content: query };
        setMessages(prev => [...prev, userMessage]);
        setIsLoading(true);
        setQuery('');

        try {
            const input: PropertyChatInput = {
                property: {
                    title: property.title[language] || property.title.fa,
                    description: property.description?.[language] || property.description?.fa || '',
                    price: property.price,
                    currency: t(`currencies.${property.currency || 'toman'}`),
                    features: property.features?.[language] || property.features?.fa || [],
                    aiAnalysis: property.aiAnalysis,
                    aiSummary: property.aiSummary?.[language] || property.aiSummary?.fa,
                },
                query: query,
            };
            const result = await propertyChat(input);
            const assistantMessage: Message = { role: 'assistant', content: result.answer };
            setMessages(prev => [...prev, assistantMessage]);
        } catch (error) {
            console.error("AI chat failed:", error);
            const errorMessage: Message = { role: 'assistant', content: t('property_chat.error') };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Card className="mt-8">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="text-primary" />
                    {t('property_chat.title')}
                </CardTitle>
                 <CardDescription>{t('property_chat.description')}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4 h-64 overflow-y-auto p-4 border rounded-md bg-muted/50">
                    {messages.map((msg, index) => (
                        <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-xs md:max-w-md lg:max-w-lg rounded-lg px-4 py-2 ${msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-card'}`}>
                                <p className="text-sm">{msg.content}</p>
                            </div>
                        </div>
                    ))}
                     {isLoading && (
                        <div className="flex justify-start">
                            <div className="bg-card rounded-lg px-4 py-2 flex items-center gap-2">
                                 <Loader2 className="h-4 w-4 animate-spin" />
                                 <p className="text-sm text-muted-foreground">{t('property_chat.thinking')}</p>
                             </div>
                         </div>
                    )}
                </div>
            </CardContent>
            <CardFooter>
                <form onSubmit={handleChatSubmit} className="w-full flex items-center gap-2">
                    <Input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('property_chat.placeholder')}
                        disabled={isLoading}
                    />
                    <Button type="submit" size="icon" disabled={isLoading}>
                        <Send className="h-5 w-5" />
                    </Button>
                </form>
            </CardFooter>
        </Card>
    );
}

export default function PropertyDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const firestore = useFirestore();
  const { language, t, locale } = useLanguage();

  const propertyRef = useMemo(() => {
    if (!id) return null;
    return doc(firestore, 'properties', id);
  }, [firestore, id]);

  const { data: property, isLoading, error } = useDoc<Property>(propertyRef);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return <div className="text-center text-red-500 py-8">{t('property_detail.load_error')}</div>;
  }

  if (!property) {
    return <div className="text-center text-muted-foreground py-8">{t('property_detail.not_found')}</div>;
  }

  const formattedPrice = property.price > 0
    ? `${new Intl.NumberFormat(locale).format(property.price)} ${t(`currencies.${property.currency || 'toman'}`)}`
    : t('property_card.negotiable');
  
  const images = property.imageUrls && property.imageUrls.length > 0 ? property.imageUrls : ['https://picsum.photos/seed/not-available/1280/720'];

  return (
    <div className="container mx-auto max-w-4xl py-8 px-4">
      <Card className="overflow-hidden">
        <CardHeader className="p-0">
           <Carousel className="w-full" opts={{ direction: 'rtl', loop: true }}>
              <CarouselContent>
                {images.map((url, index) => (
                  <CarouselItem key={index}>
                    <div className="relative w-full h-64 md:h-96">
                      <Image
                        src={url}
                        alt={t('property_detail.image_alt').replace('{title}', property.title[language] || property.title.fa).replace('{index}', (index + 1).toString())}
                        fill
                        className="object-cover"
                        sizes="(max-width: 768px) 100vw, 896px"
                      />
                    </div>
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious className="start-4" />
              <CarouselNext className="end-4" />
            </Carousel>
        </CardHeader>
        <CardContent className="p-6">
            <CardTitle className="text-3xl font-bold">{property.title[language] || property.title.fa}</CardTitle>
            <p className="text-2xl text-teal-600 font-semibold mt-2">{formattedPrice}</p>
            
            {property.aiSummary?.[language] && (
                <div className="mt-6 p-4 bg-muted/50 rounded-lg">
                    <h3 className="font-bold text-lg flex items-center gap-2"><Sparkles className="text-primary" /> {t('property_detail.ai_analysis_title')}</h3>
                    <p className="mt-2 text-muted-foreground whitespace-pre-wrap">{property.aiSummary[language]}</p>
                </div>
            )}

            {property.description?.[language] && (
                <div className="mt-6">
                    <h3 className="font-bold text-lg">{t('property_detail.description_title')}</h3>
                    <p className="mt-2 text-muted-foreground whitespace-pre-wrap">{property.description[language]}</p>
                </div>
            )}

            {(property.features?.[language] && property.features[language].length > 0) && (
                <div className="mt-6">
                    <h3 className="font-bold text-lg">{t('property_detail.features_title')}</h3>
                    <div className="flex flex-wrap gap-2 mt-2">
                    {property.features[language].map((feature, index) => (
                        <Badge key={index} variant="secondary">{feature}</Badge>
                    ))}
                    </div>
                </div>
            )}
        </CardContent>
      </Card>
      <PropertyChat property={property} />
    </div>
  );
}
