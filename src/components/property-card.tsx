'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { Property, LocalizedString } from '@/lib/property-data';
import {
  Card,
  CardFooter,
  CardHeader,
  CardContent
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2, BedDouble, Bath, Ruler, Heart, Sparkles, Clock, RefreshCw, Eye, Repeat, ShieldAlert, Clock3, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { PolarGrid, PolarAngleAxis, Radar, RadarChart } from "recharts"
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { AIAnalysis } from '@/lib/property-data';
import { formatDistanceToNow } from 'date-fns';
import { enUS, ar, tr, ru, de, uk } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';
import { useFirebase } from '@/firebase/provider';
import { doc, updateDoc, increment } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';


const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
  de: de,
  uk: uk,
};

type PropertyCardProps = {
  property: Property & {
    creatorPhotoURL?: string;
    creatorDisplayName?: string;
    similarity?: number;
  };
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  isExpired?: boolean;
  onRenew?: (id: string) => void;
  showStatus?: boolean;
};

function PropertyRadarChart({ analysis, t }: { analysis: AIAnalysis; t: (key: string) => string; }) {
    if (!analysis) return null;

    const chartData = [
      { metric: t('property_card.analysis.student'), score: analysis.studentSuitability || 0, fullMark: 10 },
      { metric: t('property_card.analysis.family'), score: analysis.familySuitability || 0, fullMark: 10 },
      { metric: t('property_card.analysis.investment'), score: analysis.investmentPotential || 0, fullMark: 10 },
      { metric: t('property_card.analysis.luxury'), score: analysis.luxuryLevel || 0, fullMark: 10 },
    ].filter(item => typeof item.score === 'number' && !isNaN(item.score) && item.score > 0); 

    if (chartData.length < 3) { 
        return (
             <div className="flex flex-col items-center justify-center text-center text-muted-foreground h-full p-4">
                <Sparkles className="w-8 h-8 mb-2" />
                <p className="text-xs">{t('property_card.analysis.no_data')}</p>
            </div>
        )
    }

    const chartConfig = {
      score: {
        label: t('property_card.analysis.score'),
        color: "hsl(var(--primary))",
      },
    } satisfies ChartConfig;

    return (
        <ChartContainer config={chartConfig} className="mx-auto aspect-square h-40">
            <RadarChart data={chartData} margin={{ top: 10, right: 10, bottom: 10, left: 10 }}>
                <ChartTooltip
                    cursor={false}
                    content={<ChartTooltipContent indicator="dot" />}
                />
                <PolarAngleAxis dataKey="metric" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }} />
                <PolarGrid gridType="polygon" />
                <Radar
                    dataKey="score"
                    fill="var(--color-score)"
                    fillOpacity={0.6}
                    stroke="var(--color-score)"
                    dot={{
                        r: 2,
                        fill: "var(--color-score)",
                    }}
                    domain={[0, 10]}
                />
            </RadarChart>
        </ChartContainer>
    );
}


export default function PropertyCard({ property, onEdit, onDelete, isExpired, onRenew, showStatus }: PropertyCardProps) {
  const { language, t, locale, formatPrice, preferredCurrency } = useLanguage();
  const { firestore, user } = useFirebase();
  const { toast } = useToast();
  const title = property.title[language] || property.title.fa;

  const imageUrl = (property.imageUrls && property.imageUrls.length > 0) 
    ? property.imageUrls[0] 
    : 'https://placehold.co/600x400?text=No+Image';

  // Format price with potential global currency conversion
  const originalPrice = property.transactionType === 'rent' ? property.rentPrice : property.price;
  const originalCurrency = property.currency || 'usd';
  
  let formattedPriceValue = formatPrice(originalPrice || 0, originalCurrency);
  
  // If user selected a specific currency and it's NOT the original, show a conversion indicator
  const isConverted = preferredCurrency !== 'original' && originalCurrency !== preferredCurrency;
  
  const displayPrice = property.transactionType === 'rent'
    ? `${formattedPriceValue} / ${t('property_card.monthly')}`
    : formattedPriceValue;
  
  const similarityPercentage = property.similarity != null && !isNaN(property.similarity) ? Math.round(property.similarity * 100) : null;
  
  const features = property.interiorFeatures
    ?.map(f => typeof f === 'string' ? f : (f[language as keyof LocalizedString] || f.fa))
    .filter(Boolean)
    .slice(0, 3) ?? [];

  const safeDate = property.createdAt && typeof property.createdAt.toDate === 'function' 
    ? property.createdAt.toDate() 
    : (property.createdAt as any)?.seconds 
      ? new Date((property.createdAt as any).seconds * 1000) 
      : null;

  const timeSinceCreation = safeDate
    ? formatDistanceToNow(safeDate, { addSuffix: true, locale: dateLocales[language] })
    : '';
    
  const handleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!user) {
        toast({
            variant: 'destructive',
            title: t('profile.login_card_title'),
            description: t('property_card.like_login_required'),
        });
        return;
    }

    if (!property.id) return;
    const propertyRef = doc(firestore, 'properties', property.id);
    
    try {
        await updateDoc(propertyRef, {
            likeCount: increment(1)
        });
        toast({
            title: t('property_card.like_success_title'),
        });
    } catch (error) {
        console.error("Error liking property:", error);
        toast({
            variant: 'destructive',
            title: t('property_card.like_error_title'),
            description: t('property_card.like_error_desc')
        })
    }
  };

  const handleCompare = (e: React.MouseEvent) => {
    e.stopPropagation();
    toast({title: "Coming Soon!", description: "Compare functionality will be added in a future update."});
  };

  const statusBadge = () => {
    if (!showStatus) return null;
    switch(property.status) {
        case 'pending': return <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 gap-1"><Clock3 className="h-3 w-3"/> {t('property_status.pending')}</Badge>;
        case 'rejected': return <Badge variant="destructive" className="gap-1"><ShieldAlert className="h-3 w-3"/> {t('property_status.rejected')}</Badge>;
        case 'published': return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 gap-1"><CheckCircle2 className="h-3 w-3"/> {t('property_status.published')}</Badge>;
        default: return null;
    }
  }

  const bedroomDisplay = property.roomLayout || property.bedrooms || 0;

  return (
    <Card className="overflow-hidden shadow-xl hover:shadow-2xl transition-all duration-300 flex flex-col h-full group relative hover:-translate-y-1">
        {isExpired && onRenew && (
            <div className="absolute inset-0 bg-card/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center gap-4 p-4 text-center">
                <Badge variant="destructive" className="text-base py-1 px-4">{t('property_card.expired')}</Badge>
                <p className="text-sm text-muted-foreground">{t('property_card.expired_desc')}</p>
                <Button onClick={() => onRenew(property.id)}>
                    <RefreshCw className="ms-2 h-4 w-4" />
                    {t('property_card.renew')}
                </Button>
            </div>
        )}
        <CardHeader className="p-0 relative">
            {similarityPercentage !== null && (
            <Badge variant="default" className="z-10 absolute top-3 start-3 border border-background/50 shadow-md">
                {t('home.similarity').replace('{score}', similarityPercentage.toString())}
            </Badge>
            )}
            <div className="z-10 absolute top-3 end-3 flex flex-col items-end gap-2">
                {timeSinceCreation && !isExpired && (
                <Badge variant="secondary" className="border border-background/50 shadow-md flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {timeSinceCreation}
                </Badge>
                )}
                {statusBadge()}
            </div>

            <div className="relative w-full h-48 bg-white">
                <Link href={`/property/${property.id}`}>
                    <Image
                    src={imageUrl}
                    alt={title || 'تصویر ملک'}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                </Link>
            </div>
        </CardHeader>
        <CardContent className="p-4 flex flex-col flex-grow">
          <h3 className="font-bold text-lg leading-tight truncate">
            <Link href={`/property/${property.id}`} className="hover:underline">{title}</Link>
          </h3>
          <div className="mt-1 flex flex-col gap-0.5">
            <p className="text-primary font-black text-lg">{displayPrice}</p>
            {isConverted && (
              <p className="text-[10px] text-muted-foreground italic flex items-center gap-1">
                <RefreshCw className="h-2 w-2" />
                {t('filter.converted_notice')}
              </p>
            )}
          </div>
          
          <div className="mt-4 flex-grow grid grid-cols-2 gap-x-4">
            <div className="flex flex-col items-center justify-center">
                {property.aiAnalysis ? (
                    <PropertyRadarChart analysis={property.aiAnalysis} t={t} />
                ) : (
                    <div className="flex flex-col items-center justify-center text-center text-muted-foreground h-full p-4">
                        <Sparkles className="w-8 h-8 mb-2" />
                        <p className="text-xs">{t('property_card.analysis.no_data')}</p>
                    </div>
                )}
            </div>

            <div className="flex flex-col justify-center gap-4 border-s ps-4">
                <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2"><BedDouble className="w-4 h-4 text-primary/80" /><span>{bedroomDisplay} {t('property_card.bedrooms')}</span></div>
                  <div className="flex items-center gap-2"><Bath className="w-4 h-4 text-primary/80" /><span>{property.bathrooms || 0} {t('property_card.bathrooms')}</span></div>
                  <div className="flex items-center gap-2"><Ruler className="w-4 h-4 text-primary/80" /><span>{property.size || 0} m²</span></div>
                </div>
                {features.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                        {features.map((feature, index) => (
                            <Badge key={index} variant="secondary" className="text-[10px] px-1.5 py-0">{feature}</Badge>
                        ))}
                    </div>
                )}
            </div>
        </div>

        </CardContent>
        
        {(onEdit && onDelete) ? (
            <CardFooter className="flex justify-end gap-2 p-3 bg-muted/50">
                <Button variant="outline" size="sm" onClick={() => onEdit(property.id)}>
                    <Pencil className="ms-2 h-4 w-4" />
                    {t('property_card.edit')}
                </Button>
                <Button variant="destructive" size="sm" onClick={() => onDelete(property.id)}>
                    <Trash2 className="ms-2 h-4 w-4" />
                    {t('property_card.delete')}
                </Button>
            </CardFooter>
        ) : (
             <CardFooter className="p-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1" title="Views">
                        <Eye className="h-4 w-4" />
                        <span>{property.viewCount ?? 0}</span>
                    </div>
                     <div className="flex items-center gap-1" title="Likes">
                        <Heart className="h-4 w-4" />
                        <span>{property.likeCount ?? 0}</span>
                    </div>
                </div>

                <div className="flex items-center gap-1">
                     <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleLike} title={t('profile.favorites')}>
                        <Heart className="h-4 w-4 text-muted-foreground hover:text-red-500 hover:fill-red-500/20 transition-colors" />
                     </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleCompare} title="مقایسه">
                        <Repeat className="h-4 w-4 text-muted-foreground" />
                     </Button>
                    {property.creatorPhotoURL ? (
                        <div title={property.creatorDisplayName?.[language] || property.creatorDisplayName?.['fa']}>
                            <Avatar className="h-9 w-9 border-2 border-background">
                                <AvatarImage src={property.creatorPhotoURL} alt={property.creatorDisplayName?.[language] || property.creatorDisplayName?.['fa']} />
                                <AvatarFallback>{property.creatorDisplayName?.[language]?.[0] || property.creatorDisplayName?.['fa']?.[0]}</AvatarFallback>
                            </Avatar>
                        </div>
                    ) : <div className="h-9 w-9" />}
                </div>
            </CardFooter>
        )}
    </Card>
  );
}
