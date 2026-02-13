'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { Property } from '@/lib/property-data';
import {
  Card,
  CardFooter,
  CardHeader,
  CardContent
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2, BedDouble, Bath, Ruler, Heart, ThumbsUp, Scale, Sparkles, Clock, RefreshCw } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { PolarGrid, PolarAngleAxis, Radar, RadarChart } from "recharts"
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { AIAnalysis } from '@/lib/property-data';
import { formatDistanceToNow } from 'date-fns';
import { enUS, ar, tr, ru } from 'date-fns/locale';
import { faIR } from 'date-fns/locale/fa-IR';
import type { Locale } from 'date-fns';


const dateLocales: Record<string, Locale> = {
  fa: faIR,
  en: enUS,
  ar: ar,
  tr: tr,
  ru: ru,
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
};

function PropertyRadarChart({ analysis, t }: { analysis: AIAnalysis; t: (key: string) => string; }) {
    const chartData = [
      { metric: t('property_card.analysis.student'), score: analysis.studentSuitability, fullMark: 10 },
      { metric: t('property_card.analysis.family'), score: analysis.familySuitability, fullMark: 10 },
      { metric: t('property_card.analysis.investment'), score: analysis.investmentPotential, fullMark: 10 },
      { metric: t('property_card.analysis.luxury'), score: analysis.luxuryLevel, fullMark: 10 },
    ].filter(item => item.score > 0); // Filter out items with a score of 0

    if (chartData.length < 3) { // Radar chart needs at least 3 points to render correctly
        return (
             <div className="flex flex-col items-center justify-center text-center text-muted-foreground h-full p-4">
                <Sparkles className="w-8 h-8 mb-2" />
                <p className="text-xs">{t('property_card.analysis.not_enough_data')}</p>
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


export default function PropertyCard({ property, onEdit, onDelete, isExpired, onRenew }: PropertyCardProps) {
  const { language, t, locale } = useLanguage();
  const title = property.title[language] || property.title.fa;

  const imageUrl = (property.imageUrls && property.imageUrls.length > 0) 
    ? property.imageUrls[0] 
    : 'https://placehold.co/600x400?text=No+Image';

  let formattedPrice: string;
  if (property.transactionType === 'rent') {
    const rentPrice = property.rentPrice || 0;
    formattedPrice = rentPrice > 0 
      ? `${new Intl.NumberFormat(locale).format(rentPrice)} ${t(`currencies.${property.currency || 'toman'}`)} / ${t('property_card.monthly')}`
      : t('property_card.negotiable');
  } else { // sale
    const salePrice = property.price || 0;
    formattedPrice = salePrice > 0
      ? `${new Intl.NumberFormat(locale).format(salePrice)} ${t(`currencies.${property.currency || 'toman'}`)}`
      : t('property_card.negotiable');
  }
  
  const similarityPercentage = property.similarity != null ? Math.round(property.similarity * 100) : null;
  const features = property.features?.[language]?.slice(0, 3) ?? [];

  const timeSinceCreation = property.createdAt
    ? formatDistanceToNow(property.createdAt.toDate(), { addSuffix: true, locale: dateLocales[language] })
    : '';

  return (
    <Card className="overflow-hidden shadow-md hover:shadow-lg transition-all duration-300 flex flex-col h-full group relative">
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
            <Badge variant="default" className="z-10 absolute top-3 left-3 border border-background/50 shadow-md">
                {t('home.similarity').replace('{score}', similarityPercentage.toString())}
            </Badge>
            )}
            {timeSinceCreation && !isExpired && (
              <Badge variant="secondary" className="z-10 absolute top-3 end-3 border border-background/50 shadow-md flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {timeSinceCreation}
              </Badge>
            )}
            <div className="relative w-full h-48">
                <Link href={`/property/${property.id}`}>
                    <Image
                    src={imageUrl}
                    alt={title || 'تصویر ملک'}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                    data-ai-hint={property.imageHint}
                    />
                </Link>
            </div>
        </CardHeader>
        <CardContent className="p-4 flex flex-col flex-grow">
          <h3 className="font-bold text-lg leading-tight truncate">
            <Link href={`/property/${property.id}`} className="hover:underline">{title}</Link>
          </h3>
          <p className="text-primary font-semibold mt-1">{formattedPrice}</p>
          
          <div className="mt-4 flex-grow grid grid-cols-2 gap-x-4">
            {/* Column 1: Radar Chart */}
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

            {/* Column 2: Specs and Features */}
            <div className="flex flex-col justify-center gap-4 border-s ps-4">
                {/* Specs */}
                <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2"><BedDouble className="w-4 h-4 text-primary/80" /><span>{property.bedrooms || 0} {t('property_card.bedrooms')}</span></div>
                  <div className="flex items-center gap-2"><Bath className="w-4 h-4 text-primary/80" /><span>{property.bathrooms || 0} {t('property_card.bathrooms')}</span></div>
                  <div className="flex items-center gap-2"><Ruler className="w-4 h-4 text-primary/80" /><span>{property.size || 0} m²</span></div>
                </div>
                {/* Features */}
                {features.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                        {features.map((feature, index) => (
                            <Badge key={index} variant="secondary" className="text-xs">{feature}</Badge>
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
                <div className="flex items-center">
                    <Button variant="ghost" size="icon" className="w-8 h-8">
                        <Heart className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="w-8 h-8">
                        <ThumbsUp className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="w-8 h-8">
                        <Scale className="h-4 w-4 text-muted-foreground" />
                    </Button>
                </div>
                 {property.creatorPhotoURL ? (
                    <Link href={'#'} title={property.creatorDisplayName}>
                        <Avatar className="h-9 w-9 border-2 border-background">
                            <AvatarImage src={property.creatorPhotoURL} alt={property.creatorDisplayName || 'User'} />
                            <AvatarFallback>{property.creatorDisplayName?.[0]}</AvatarFallback>
                        </Avatar>
                    </Link>
                ) : <div className="h-9 w-9" />}
            </CardFooter>
        )}
    </Card>
  );
}
