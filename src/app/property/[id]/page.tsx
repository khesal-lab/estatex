'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore, useUser, useAnalytics } from '@/firebase/provider';
import { useLanguage } from '@/context/language-context';
import { doc, collection, updateDoc, increment, addDoc, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { logCustomEvent } from '@/firebase/analytics';
import Image from 'next/image';
import { Loader2, MessageSquare, Send, Sparkles, BedDouble, Bath, Ruler, Check, ShieldCheck, Building, FileText, Landmark, CalendarClock, Calendar, Home, Waves, Trees, MapPin, Info, BadgeCheck, RefreshCw } from 'lucide-react';
import { Property, LocalizedString } from '@/lib/property-data';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { propertyChat, PropertyChatInput } from '@/ai/flows/property-chat';
import PropertyCard from '@/components/property-card';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { Separator } from '@/components/ui/separator';
import Map, { Marker } from 'react-map-gl';
import { parseEmbedding } from '@/app/page';
import {
    validateVisitWindow,
} from '@/lib/visit-scheduling';

const MANUAL_LOCATION_TOKEN = '@@MANUAL_LOCATION@@';

function getLocalDateInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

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
                    currency: property.currency && property.currency !== 'null' ? t(`currencies.${property.currency}`) : '',
                    features: property.interiorFeatures?.map(f => typeof f === 'string' ? f : (f[language as keyof LocalizedString] || f.fa)) || [],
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
        <Card className="mt-8 border-primary/10 shadow-lg">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="text-primary" />
                    {t('property_chat.title')}
                </CardTitle>
                 <CardDescription>{t('property_chat.description')}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4 h-64 overflow-y-auto p-4 border rounded-xl bg-muted/30">
                    {messages.length === 0 && (
                        <p className="text-center text-muted-foreground text-sm py-12">{t('property_chat.no_questions')}</p>
                    )}
                    {messages.map((msg, index) => (
                        <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-xs md:max-w-md lg:max-w-lg rounded-2xl px-4 py-2 ${msg.role === 'user' ? 'bg-primary text-primary-foreground rounded-tr-none' : 'bg-card border rounded-tl-none shadow-sm'}`}>
                                <p className="text-sm">{msg.content}</p>
                            </div>
                        </div>
                    ))}
                     {isLoading && (
                        <div className="flex justify-start">
                            <div className="bg-card border rounded-2xl rounded-tl-none px-4 py-2 flex items-center gap-2 shadow-sm">
                                 <Loader2 className="h-4 w-4 animate-spin text-primary" />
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
                        className="rounded-full"
                    />
                    <Button type="submit" size="icon" disabled={isLoading} className="rounded-full">
                        <Send className="h-5 w-5" />
                    </Button>
                </form>
            </CardFooter>
        </Card>
    );
}

function cosineSimilarity(vecA: number[], vecB: number[]): number {
    if (!vecA || !vecB || vecA.length === 0 || vecA.length !== vecB.length) return 0;
    let dotProduct = 0, normA = 0, normB = 0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export default function PropertyDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const firestore = useFirestore();
  const analytics = useAnalytics();
  const { language, t, formatPrice, preferredCurrency } = useLanguage();
  const { user } = useUser();
  const { toast } = useToast();

  const propertyRef = useMemo(() => id ? doc(firestore, 'properties', id) : null, [firestore, id]);
  const { data: property, isLoading } = useDoc<Property>(propertyRef);
  
  const propertiesRef = useMemo(() => query(collection(firestore, 'properties'), where('status', '==', 'published')), [firestore]);
  const { data: allProperties } = useCollection<Property>(propertiesRef);

  const [similarProperties, setSimilarProperties] = useState<Property[]>([]);
  const [isRequestingVisit, setIsRequestingVisit] = useState(false);
  const [visitRequestSent, setVisitRequestSent] = useState(false);
  const [preferredDateStart, setPreferredDateStart] = useState(() => getLocalDateInputValue(new Date()));
  const [preferredDateEnd, setPreferredDateEnd] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return getLocalDateInputValue(date);
  });
  const [preferredTimeStart, setPreferredTimeStart] = useState('09:00');
  const [preferredTimeEnd, setPreferredTimeEnd] = useState('18:00');
  const [timezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [isVisitDialogOpen, setIsVisitDialogOpen] = useState(false);
  const viewCountedRef = useRef(false);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const dir = ['fa', 'ar'].includes(language) ? 'rtl' : 'ltr';

  useEffect(() => {
    if (propertyRef && !isLoading && !viewCountedRef.current) {
      viewCountedRef.current = true;
      updateDoc(propertyRef, { viewCount: increment(1) }).catch(() => {});
    }
  }, [propertyRef, isLoading]);

  useEffect(() => {
    const currentEmbedding = parseEmbedding(property?.embedding);
    if (property && currentEmbedding.length > 0 && allProperties) {
        const now = new Date();
        const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;

        const similar = allProperties
            .filter(p => {
              if (p.id === property.id) return false;
              
              // Standard 2026: Only active properties
              const safeDate = p.createdAt && typeof p.createdAt.toDate === 'function' 
                ? p.createdAt.toDate() 
                : (p.createdAt as any)?.seconds 
                  ? new Date((p.createdAt as any).seconds * 1000) 
                  : null;

              if (!safeDate) return true;
              return now.getTime() <= (safeDate.getTime() + thirtyDaysInMs);
            })
            .map(p => ({ ...p, similarity: cosineSimilarity(currentEmbedding, parseEmbedding(p.embedding)) }))
            .filter(p => p.similarity > 0.7)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, 10);
        setSimilarProperties(similar);
    }
  }, [property, allProperties]);

  useEffect(() => {
    if (!user || !property) return;
    const checkExistingRequest = async () => {
      const q = query(collection(firestore, 'visitRequests'), where('propertyId', '==', property.id), where('requesterId', '==', user.uid));
      const snap = await getDocs(q);
      const hasActiveRequest = snap.docs.some((docSnap) => {
        const status = docSnap.data()?.status;
        return ['requested', 'proposed', 'confirmed'].includes(status);
      });
      if (hasActiveRequest) setVisitRequestSent(true);
    };
    checkExistingRequest();
  }, [user, property, firestore]);

  const handleRequestVisit = async () => {
    if (isRequestingVisit || visitRequestSent) return;
    if (!user) {
      toast({ variant: 'destructive', title: t('profile.login_card_title') });
      return;
    }
    if (!property) return;

    logCustomEvent(analytics, 'click_request_visit', { 
      property_id: property.id, 
      user_id: user.uid 
    });

    setIsRequestingVisit(true);
    try {
      const windowError = validateVisitWindow({
        preferredDateStart: new Date(preferredDateStart),
        preferredDateEnd: new Date(preferredDateEnd),
        preferredTimeStart,
        preferredTimeEnd,
      });

      if (windowError) {
        toast({ variant: 'destructive', title: t(`visits.validation_${windowError}`) });
        setIsRequestingVisit(false);
        return;
      }

      const q = query(collection(firestore, 'visitRequests'), where('requesterId', '==', user.uid), where('status', 'in', ['requested', 'proposed', 'confirmed']));
      const snap = await getDocs(q);
      
      if (snap.size >= 5) {
        logCustomEvent(analytics, 'error_request_visit', { 
          reason: 'limit_reached',
          user_id: user.uid 
        });
        toast({ variant: 'destructive', title: t('profile.visits_limit_reached_title') });
        setIsRequestingVisit(false);
        return;
      }

      await addDoc(collection(firestore, 'visitRequests'), {
        propertyId: property.id,
        propertyTitle: property.title[language] || property.title.fa,
        propertyOwnerId: property.userId,
        requesterId: user.uid,
        requesterName: user.displayName || 'Unknown',
        requesterEmail: user.email || 'Unknown',
        status: 'requested',
        preferredDateStart: new Date(preferredDateStart),
        preferredDateEnd: new Date(preferredDateEnd),
        preferredTimeStart,
        preferredTimeEnd,
        timezone,
        finalAppointmentAt: null,
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      logCustomEvent(analytics, 'success_request_visit', { 
        property_id: property.id, 
        user_id: user.uid 
      });

      toast({ title: t('visits.request_success_title') });
      setVisitRequestSent(true);
      setIsVisitDialogOpen(false);
    } catch (error: any) {
      logCustomEvent(analytics, 'error_request_visit', { 
        reason: 'system_error',
        message: error.message,
        user_id: user.uid 
      });
      toast({ variant: "destructive", title: t('visits.request_error_title') });
    } finally {
      setIsRequestingVisit(false);
    }
  };

  if (isLoading) return <div className="flex justify-center items-center h-screen"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!property) return <div className="text-center py-24">{t('property_detail.not_found')}</div>;

  const images = property.imageUrls && property.imageUrls.length > 0 ? property.imageUrls : ['https://picsum.photos/seed/not-available/1280/720'];
  
  const keyDetails = [
    { icon: BedDouble, label: t('property_detail.bedrooms'), value: property.roomLayout || property.bedrooms || '-' },
    { icon: Bath, label: t('property_detail.bathrooms'), value: property.bathrooms || '-' },
    { icon: Ruler, label: t('property_detail.size'), value: property.size ? `${property.size} m²` : '-' },
    { icon: Building, label: t('property_detail.property_type'), value: property.propertyType ? t(`add_property_form.sub_type_options.${property.propertyType}`) : '-' },
    { icon: Calendar, label: t('property_detail.year_built'), value: property.yearBuilt || '-' },
    { icon: Check, label: t('property_detail.furnished'), value: property.isFurnished ? t('yes') : t('no') },
  ];

  const originalPrice = property.transactionType === 'rent' ? property.rentPrice : property.price;
  const originalCurrency = property.currency || 'usd';
  const formattedPriceValue = formatPrice(originalPrice || 0, originalCurrency);
  const isConverted = preferredCurrency !== 'original' && originalCurrency !== preferredCurrency;

  const priceStr = property.transactionType === 'rent' 
    ? `${formattedPriceValue} / ${t('property_card.monthly')}`
    : formattedPriceValue;

  const locationText = property.location?.address === MANUAL_LOCATION_TOKEN 
    ? t('add_property_form.manual_location') 
    : (property.location?.address || (property.location ? t('property_detail.location_detected') : t('property_detail.location_not_found')));

  const renderFeatureBadge = (f: LocalizedString | string, index: number) => {
    const label = typeof f === 'string' ? f : (f[language as keyof LocalizedString] || f.fa);
    if (!label) return null;
    return (
      <Badge key={index} variant="secondary" className="bg-white border-muted shadow-sm px-3 py-1.5 text-sm">
        {label}
      </Badge>
    );
  };

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4 space-y-8">
      <Card className="overflow-hidden border-none shadow-2xl">
        <CardHeader className="p-0 relative">
           <Carousel className="w-full" opts={{ direction: dir, loop: true }}>
              <CarouselContent>
                {images.map((url, index) => (
                  <CarouselItem key={index}>
                    <div className="relative w-full h-[400px] md:h-[550px]">
                      <Image src={url} alt="property" fill className="object-cover" priority={index === 0} />
                    </div>
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious className="start-6 bg-white/20 backdrop-blur-md border-none text-white hover:bg-white/40" />
              <CarouselNext className="end-6 bg-white/20 backdrop-blur-md border-none text-white hover:bg-white/40" />
            </Carousel>
            <div className="absolute top-6 start-6 flex flex-col gap-2">
                <Badge className="bg-primary/90 text-white px-4 py-1 text-sm shadow-xl backdrop-blur-md">{t(`transaction_types.${property.transactionType}`)}</Badge>
                {property.suitableForCitizenship && <Badge className="bg-green-600/90 text-white px-4 py-1 text-sm shadow-xl backdrop-blur-md flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Citizenship Ready</Badge>}
            </div>
        </CardHeader>
        <CardContent className="p-8">
            <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-6">
                <div className="space-y-2 flex-1">
                    <h1 className="text-4xl font-black tracking-tight">{property.title[language] || property.title.fa}</h1>
                    <p className="text-muted-foreground flex items-center gap-1"><MapPin className="h-4 w-4 text-primary" /> {locationText}</p>
                </div>
                <div className="text-start md:text-end space-y-4">
                    <div className="flex flex-col gap-1 md:items-end">
                      <p className="text-4xl font-black text-primary">{priceStr}</p>
                      {isConverted && (
                        <p className="text-xs text-muted-foreground italic flex items-center gap-1">
                          <RefreshCw className="h-3 w-3" />
                          {t('filter.converted_notice')}
                        </p>
                      )}
                    </div>
                    {user?.uid !== property.userId && (
                        <div className="rounded-2xl border p-4 bg-muted/20">
                            <Dialog open={isVisitDialogOpen} onOpenChange={(open) => {
                                if (isRequestingVisit) return;
                                setIsVisitDialogOpen(open);
                            }}>
                                {visitRequestSent ? (
                                    <div
                                        role="status"
                                        aria-live="polite"
                                        aria-label={t('property_detail.request_sent')}
                                        className="inline-flex items-center justify-center rounded-full px-8 shadow-lg shadow-primary/20 w-full h-11 bg-primary/70 text-primary-foreground"
                                    >
                                        <CalendarClock className="me-2 h-5 w-5" />
                                        {t('property_detail.request_sent')}
                                    </div>
                                ) : (
                                <DialogTrigger asChild>
                                    <Button disabled={isRequestingVisit || visitRequestSent} size="lg" className="rounded-full px-8 shadow-lg shadow-primary/20 w-full">
                                        {isRequestingVisit ? <Loader2 className="animate-spin" /> : <CalendarClock className="me-2 h-5 w-5" />}
                                        {t('property_detail.request_visit')}
                                    </Button>
                                </DialogTrigger>
                                )}
                                <DialogContent aria-busy={isRequestingVisit}>
                                    <DialogHeader>
                                        <DialogTitle>{t('visits.request_window_title')}</DialogTitle>
                                    </DialogHeader>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-start">
                                        <div className="space-y-1">
                                            <label htmlFor="preferred-date-start" className="text-xs text-muted-foreground">{t('visits.preferred_date_start')}</label>
                                            <Input id="preferred-date-start" type="date" value={preferredDateStart} onChange={(e) => setPreferredDateStart(e.target.value)} />
                                        </div>
                                        <div className="space-y-1">
                                            <label htmlFor="preferred-date-end" className="text-xs text-muted-foreground">{t('visits.preferred_date_end')}</label>
                                            <Input id="preferred-date-end" type="date" value={preferredDateEnd} onChange={(e) => setPreferredDateEnd(e.target.value)} />
                                        </div>
                                        <div className="space-y-1">
                                            <label htmlFor="preferred-time-start" className="text-xs text-muted-foreground">{t('visits.preferred_time_start')}</label>
                                            <Input id="preferred-time-start" type="time" value={preferredTimeStart} onChange={(e) => setPreferredTimeStart(e.target.value)} />
                                        </div>
                                        <div className="space-y-1">
                                            <label htmlFor="preferred-time-end" className="text-xs text-muted-foreground">{t('visits.preferred_time_end')}</label>
                                            <Input id="preferred-time-end" type="time" value={preferredTimeEnd} onChange={(e) => setPreferredTimeEnd(e.target.value)} />
                                        </div>
                                    </div>
                                    <div className="text-xs text-muted-foreground">{t('visits.timezone_label')}: {timezone}</div>
                                    <DialogFooter>
                                        <Button variant="outline" onClick={() => setIsVisitDialogOpen(false)}>{t('profile.cancel')}</Button>
                                        <Button onClick={handleRequestVisit} disabled={isRequestingVisit}>
                                            {isRequestingVisit && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                                            {t('property_detail.request_visit')}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </div>
                    )}
                </div>
            </div>
            
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mt-12 bg-muted/30 p-6 rounded-3xl border border-muted">
                {keyDetails.map((detail, i) => (
                    <div key={i} className="flex flex-col items-center justify-center text-center p-2">
                        <detail.icon className="h-6 w-6 text-primary/60 mb-2" />
                        <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">{detail.label}</p>
                        <p className="font-bold text-sm">{detail.value}</p>
                    </div>
                ))}
            </div>

            {property.aiSummary?.[language] && (
                <div className="mt-12 p-8 bg-gradient-to-br from-primary/5 to-accent/5 rounded-3xl border border-primary/10 relative overflow-hidden">
                    <Sparkles className="absolute top-4 end-4 text-primary/20 h-12 w-12" />
                    <h3 className="font-black text-xl flex items-center gap-2 mb-4"><Sparkles className="text-primary h-5 w-5" /> {t('property_detail.ai_analysis_title')}</h3>
                    <p className="text-muted-foreground leading-relaxed text-lg whitespace-pre-wrap relative z-10">{property.aiSummary[language]}</p>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 mt-12">
                <div className="lg:col-span-2 space-y-8">
                    <section className="space-y-4">
                        <h3 className="font-black text-2xl flex items-center gap-2"><Info className="h-6 w-6 text-primary" /> {t('property_detail.description_title')}</h3>
                        <p className="text-muted-foreground leading-relaxed text-lg whitespace-pre-wrap">{property.description?.[language] || property.description?.fa}</p>
                    </section>

                    <Separator className="opacity-50" />

                    {(property.interiorFeatures || property.exteriorFeatures || property.viewFeatures) && (
                        <section className="space-y-6">
                            <h3 className="font-black text-2xl flex items-center gap-2"><BadgeCheck className="h-6 w-6 text-primary" /> {t('property_detail.features_title')}</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                {property.interiorFeatures && property.interiorFeatures.length > 0 && (
                                    <div className="space-y-3">
                                        <h4 className="font-bold text-sm text-primary uppercase flex items-center gap-2"><Home className="h-4 w-4" /> {t('add_property_form.feature_sections.interior')}</h4>
                                        <div className="flex flex-wrap gap-2">
                                            {property.interiorFeatures.map((f, i) => renderFeatureBadge(f, i))}
                                        </div>
                                    </div>
                                )}
                                {property.viewFeatures && property.viewFeatures.length > 0 && (
                                    <div className="space-y-3">
                                        <h4 className="font-bold text-sm text-primary uppercase flex items-center gap-2"><Waves className="h-4 w-4" /> {t('add_property_form.feature_sections.view')}</h4>
                                        <div className="flex flex-wrap gap-2">
                                            {property.viewFeatures.map((f, i) => renderFeatureBadge(f, i))}
                                        </div>
                                    </div>
                                )}
                                {property.exteriorFeatures && property.exteriorFeatures.length > 0 && (
                                    <div className="space-y-3 md:col-span-2">
                                        <h4 className="font-bold text-sm text-primary uppercase flex items-center gap-2"><Trees className="h-4 w-4" /> {t('add_property_form.feature_sections.exterior')}</h4>
                                        <div className="flex flex-wrap gap-2">
                                            {property.exteriorFeatures.map((f, i) => renderFeatureBadge(f, i))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    )}
                </div>

                <div className="space-y-8">
                    <PropertyChat property={property} />
                    
                    {property.location && mapboxToken && (
                        <Card className="rounded-3xl overflow-hidden border-none shadow-xl h-64">
                            <Map
                                mapboxAccessToken={mapboxToken}
                                initialViewState={{ longitude: property.location.lng, latitude: property.location.lat, zoom: 12 }}
                                mapStyle="mapbox://styles/mapbox/streets-v11"
                                style={{ width: '100%', height: '100%' }}
                                interactive={false}
                            >
                                <Marker longitude={property.location.lng} latitude={property.location.lat} anchor="bottom" >
                                    <MapPin className="w-8 h-8 text-primary fill-current" />
                                </Marker>
                            </Map>
                        </Card>
                    )}
                </div>
            </div>
        </CardContent>
      </Card>

       {similarProperties.length > 0 && (
        <div className="mt-16 space-y-6">
            <h3 className="text-3xl font-black">{t('property_detail.similar_properties_title')}</h3>
            <ScrollArea className="w-full whitespace-nowrap rounded-3xl">
                <div className="flex w-max space-x-6 pb-6">
                    {similarProperties.map(p => (
                        <div key={p.id} className="w-[320px] sm:w-[380px]">
                            <PropertyCard property={p} />
                        </div>
                    ))}
                </div>
                <ScrollBar orientation="horizontal" className="h-2" />
            </ScrollArea>
        </div>
    )}
    </div>
  );
}