'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useUser } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import { doc, collection, updateDoc, increment, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import Image from 'next/image';
import { Loader2, MessageSquare, Send, Sparkles, BedDouble, Bath, Ruler, Check, ShieldCheck, Building, FileText, Landmark, CalendarClock, Calendar } from 'lucide-react';
import { Property } from '@/lib/property-data';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { propertyChat, PropertyChatInput } from '@/ai/flows/property-chat';
import PropertyCard from '@/components/property-card';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';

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

function cosineSimilarity(vecA: number[], vecB: number[]): number {
    if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
    let dotProduct = 0, normA = 0, normB = 0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

function parseEmbedding(emb: any): number[] {
  if (!emb) return [];
  if (typeof emb === 'string') {
    return emb.split(',').map(Number);
  }
  if (Array.isArray(emb)) return emb;
  if (emb?.values && Array.isArray(emb.values)) return emb.values;
  return [];
}

export default function PropertyDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const firestore = useFirestore();
  const { language, t, locale } = useLanguage();
  const { user } = useUser();
  const { toast } = useToast();

  const propertyRef = useMemo(() => {
    if (!id) return null;
    return doc(firestore, 'properties', id);
  }, [firestore, id]);

  const { data: property, isLoading, error } = useDoc<Property>(propertyRef);
  
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties } = useCollection<Property>(propertiesRef);

  const [similarProperties, setSimilarProperties] = useState<Property[]>([]);
  const [isRequestingVisit, setIsRequestingVisit] = useState(false);
  const [visitRequestSent, setVisitRequestSent] = useState(false);
  const viewCountedRef = useRef(false);

  // Determine direction based on language
  const dir = ['fa', 'ar'].includes(language) ? 'rtl' : 'ltr';

  useEffect(() => {
    // Increment view count once per page load when data is available
    if (propertyRef && !isLoading && !viewCountedRef.current) {
      viewCountedRef.current = true; // Mark as attempted to prevent re-triggering
      updateDoc(propertyRef, {
        viewCount: increment(1)
      }).catch(err => {
        // This is a non-critical operation, so we can fail silently.
        console.warn("Failed to increment view count:", err.message);
      });
    }
  }, [propertyRef, isLoading]);

  useEffect(() => {
    const currentEmbedding = parseEmbedding(property?.embedding);
    if (property && currentEmbedding.length > 0 && allProperties) {
        const similar = allProperties
            .filter(p => p.id !== property.id)
            .map(p => {
                const pEmb = parseEmbedding(p.embedding);
                if (pEmb.length === 0) return { ...p, similarity: 0 };
                return {
                    ...p,
                    similarity: cosineSimilarity(currentEmbedding, pEmb)
                };
            })
            .filter(p => p.similarity > 0.7) // Similarity threshold
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, 10); // Take top 10

        setSimilarProperties(similar);
    }
  }, [property, allProperties]);

  useEffect(() => {
    if (!user || !property) return;
    const checkExistingRequest = async () => {
      const visitsRef = collection(firestore, 'visitRequests');
      const q = query(visitsRef, where('propertyId', '==', property.id), where('requesterId', '==', user.uid));
      const querySnapshot = await getDocs(q);
      if (!querySnapshot.empty) {
        setVisitRequestSent(true);
      }
    };
    checkExistingRequest();
  }, [user, property, firestore]);

  const handleRequestVisit = async () => {
    if (!user) {
      toast({ variant: 'destructive', title: t('profile.login_card_title'), description: t('profile.login_card_description') });
      return;
    }
    if (!property) return;

    setIsRequestingVisit(true);
    try {
      const visitsRef = collection(firestore, 'visitRequests');

      // Check limit before writing
      const q = query(visitsRef, where('requesterId', '==', user.uid), where('status', 'in', ['pending', 'confirmed']));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.size >= 5) {
        toast({
          variant: 'destructive',
          title: t('profile.visits_limit_reached_title'),
          description: t('profile.visits_limit_reached_desc')
        });
        setIsRequestingVisit(false);
        return;
      }
      
      await addDoc(visitsRef, {
        propertyId: property.id,
        propertyTitle: property.title[language] || property.title.fa,
        propertyOwnerId: property.userId,
        requesterId: user.uid,
        requesterName: user.displayName || 'Unknown',
        requesterEmail: user.email || 'Unknown',
        status: 'pending',
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast({ title: t('visits.request_success_title'), description: t('visits.request_success_desc') });
      setVisitRequestSent(true);
    } catch (error) {
      console.error('Error requesting visit:', error);
      toast({ variant: 'destructive', title: t('visits.request_error_title'), description: t('visits.request_error_desc') });
    } finally {
      setIsRequestingVisit(false);
    }
  };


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
  
  let formattedPrice: string;
  if (property.transactionType === 'rent') {
    const rentPrice = property.rentPrice || 0;
    const deposit = property.deposit || 0;
    const priceParts = [];
    if (rentPrice > 0) {
      priceParts.push(`${new Intl.NumberFormat(locale).format(rentPrice)} ${t(`currencies.${property.currency || 'toman'}`)} / ${t('property_card.monthly')}`);
    }
    if (deposit > 0) {
      priceParts.push(`${t('property_detail.deposit')}: ${new Intl.NumberFormat(locale).format(deposit)} ${t(`currencies.${property.currency || 'toman'}`)}`);
    }
    formattedPrice = priceParts.length > 0 ? priceParts.join(' - ') : t('property_card.negotiable');
  } else {
    const salePrice = property.price || 0;
    formattedPrice = salePrice > 0
      ? `${new Intl.NumberFormat(locale).format(salePrice)} ${t(`currencies.${property.currency || 'toman'}`)}`
      : t('property_card.negotiable');
  }

  
  const images = property.imageUrls && property.imageUrls.length > 0 ? property.imageUrls : ['https://picsum.photos/seed/not-available/1280/720'];
  const keyDetails = [
    { icon: BedDouble, label: t('property_detail.bedrooms'), value: property.bedrooms ?? '-' },
    { icon: Bath, label: t('property_detail.bathrooms'), value: property.bathrooms ?? '-' },
    { icon: Ruler, label: t('property_detail.size'), value: property.size ? `${property.size} m²` : '- m²' },
    { icon: Building, label: t('property_detail.property_type'), value: property.propertyType ? t(`property_types.${property.propertyType}`) : '-' },
    { icon: Calendar, label: t('property_detail.year_built'), value: property.yearBuilt ?? '-' },
    { icon: Check, label: t('property_detail.furnished'), value: !!property.isFurnished ? t('yes') : t('no'), highlight: !!property.isFurnished },
  ];

  return (
    <div className="container mx-auto max-w-4xl py-8 px-4">
      <Card className="overflow-hidden">
        <CardHeader className="p-0 relative">
           <Carousel className="w-full" opts={{ direction: dir, loop: true }}>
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
            <h2 className="text-xl font-semibold text-primary">{t(`transaction_types.${property.transactionType || 'sale'}`)}</h2>
            <div className="flex justify-between items-center mt-1">
                <h1 className="text-3xl font-bold">{property.title[language] || property.title.fa}</h1>
                {user && user.uid !== property.userId && (
                    <Button
                      onClick={handleRequestVisit}
                      disabled={isRequestingVisit || visitRequestSent}
                      size="lg"
                    >
                      {isRequestingVisit && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                      {!isRequestingVisit && <CalendarClock className="ms-2 h-4 w-4" />}
                      {visitRequestSent ? t('property_detail.request_sent') : t('property_detail.request_visit')}
                    </Button>
                )}
            </div>
            <p className="text-2xl text-primary font-semibold mt-2">{formattedPrice}</p>
            
            <div className="mt-6">
                <h3 className="font-bold text-lg mb-3">{t('property_detail.key_details')}</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 rounded-lg border p-4">
                    {keyDetails.map(detail => (
                        <div key={detail.label} className="flex items-center gap-3">
                            <detail.icon className={`h-6 w-6 ${detail.highlight ? 'text-primary' : 'text-muted-foreground'}`} />
                            <div>
                                <p className="text-sm text-muted-foreground">{detail.label}</p>
                                <p className="font-semibold">{detail.value}</p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {property.aiSummary?.[language] && (
                <div className="mt-6 p-4 bg-muted/50 rounded-lg">
                    <h3 className="font-bold text-lg flex items-center gap-2"><Sparkles className="text-primary" /> {t('property_detail.ai_analysis_title')}</h3>
                    <p className="mt-2 text-muted-foreground whitespace-pre-wrap">{property.aiSummary[language]}</p>
                </div>
            )}
            
            {(property.suitableForCitizenship || property.deedStatus || property.reraPermitNumber) && (
                <div className="mt-6">
                    <h3 className="font-bold text-lg mb-3">{t('property_detail.investment_title')}</h3>
                     <div className="space-y-3">
                        {property.suitableForCitizenship && (
                             <div className="flex items-start gap-3 p-3 bg-green-50 border border-green-200 rounded-lg">
                                <ShieldCheck className="h-6 w-6 text-green-600 mt-1 flex-shrink-0" />
                                <div>
                                    <p className="font-semibold text-green-800">{t('add_property_form.label_suitable_for_citizenship')}</p>
                                </div>
                            </div>
                        )}
                        {property.deedStatus && property.deedStatus !== 'not_applicable' && (
                             <div className="flex items-start gap-3">
                                <FileText className="h-5 w-5 text-muted-foreground mt-1 flex-shrink-0" />
                                <div>
                                    <p className="font-semibold">{t('add_property_form.label_deed_status')}: <span className="font-normal">{t(`deed_statuses.${property.deedStatus}`)}</span></p>
                                </div>
                            </div>
                        )}
                        {property.reraPermitNumber && (
                             <div className="flex items-start gap-3">
                                <Landmark className="h-5 w-5 text-muted-foreground mt-1 flex-shrink-0" />
                                <div>
                                    <p className="font-semibold">{t('add_property_form.label_rera')}: <span className="font-mono text-sm">{property.reraPermitNumber}</span></p>
                                </div>
                            </div>
                        )}
                    </div>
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
                    <div className="flex wrap gap-2 mt-2">
                    {property.features[language].map((feature, index) => (
                        <Badge key={index} variant="secondary">{feature}</Badge>
                    ))}
                    </div>
                </div>
            )}
        </CardContent>
      </Card>
      <PropertyChat property={property} />

       {similarProperties.length > 0 && (
        <div className="mt-12">
            <h3 className="text-2xl font-bold mb-4">{t('property_detail.similar_properties_title')}</h3>
            <ScrollArea className="w-full whitespace-nowrap rounded-md">
                <div className="flex w-max space-x-4 pb-4">
                    {similarProperties.map(p => (
                        <div key={p.id} className="w-[320px] sm:w-[350px]">
                            <PropertyCard property={p} />
                        </div>
                    ))}
                </div>
                <ScrollBar orientation="horizontal" />
            </ScrollArea>
        </div>
    )}
    </div>
  );
}
