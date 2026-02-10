'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { Property } from '@/lib/property-data';
import {
  Card,
  CardFooter,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts';
import { Pencil, Trash2, BedDouble, Bath, Ruler, Building, Tag } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';

type PropertyCardProps = {
  property: Property & {
    creatorPhotoURL?: string;
    creatorDisplayName?: string;
    similarity?: number;
  };
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
};

const chartConfig = {
  value: {
    label: 'امتیاز',
    color: 'hsl(var(--primary))',
  },
} satisfies ChartConfig;


export default function PropertyCard({ property, onEdit, onDelete }: PropertyCardProps) {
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
  
  const analysisData = property.aiAnalysis ? [
      { category: t('property_card.analysis.student'), value: property.aiAnalysis.studentSuitability, fullMark: 10 },
      { category: t('property_card.analysis.family'), value: property.aiAnalysis.familySuitability, fullMark: 10 },
      { category: t('property_card.analysis.investment'), value: property.aiAnalysis.investmentPotential, fullMark: 10 },
      { category: t('property_card.analysis.luxury'), value: property.aiAnalysis.luxuryLevel, fullMark: 10 },
  ] : [];

  const similarityPercentage = property.similarity != null ? Math.round(property.similarity * 100) : null;

  return (
    <Card className="overflow-hidden shadow-md hover:shadow-lg transition-all duration-300 flex flex-col h-full group relative">
        <CardHeader className="p-0 relative">
            <div className="absolute top-3 right-3 z-10 flex gap-2">
                {property.creatorPhotoURL && (
                <div title={property.creatorDisplayName}>
                    <Avatar className="h-9 w-9 border-2 border-background shadow-sm">
                        <AvatarImage src={property.creatorPhotoURL} alt={property.creatorDisplayName || 'User'} />
                        <AvatarFallback>{property.creatorDisplayName?.[0]}</AvatarFallback>
                    </Avatar>
                </div>
                )}
                <Badge variant="secondary" className="capitalize shadow-sm">
                    {t(`transaction_types.${property.transactionType || 'sale'}`)}
                </Badge>
            </div>
            {similarityPercentage !== null && (
            <Badge variant="default" className="z-10 absolute top-3 left-3 border border-background/50 shadow-md">
                {t('home.similarity').replace('{score}', similarityPercentage.toString())}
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
        <div className="p-4 flex flex-col flex-grow">
          <h3 className="font-bold text-lg leading-tight truncate">
            <Link href={`/property/${property.id}`} className="hover:underline">{title}</Link>
          </h3>
          <p className="text-primary font-semibold mt-1">{formattedPrice}</p>
          
          <div className="flex-grow mt-4 flex flex-col justify-end">
            <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground text-center">
                <div className="flex flex-col items-center"><BedDouble className="w-4 h-4 mb-1" /><span>{property.bedrooms || 0} {t('property_card.bedrooms')}</span></div>
                <div className="flex flex-col items-center"><Bath className="w-4 h-4 mb-1" /><span>{property.bathrooms || 0} {t('property_card.bathrooms')}</span></div>
                <div className="flex flex-col items-center"><Ruler className="w-4 h-4 mb-1" /><span>{property.size || 0} m²</span></div>
            </div>
          </div>
        </div>
        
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
             <CardFooter className="p-2 pt-0 justify-center">
                 <Link href={`/property/${property.id}`} className="w-full">
                    <Button variant="outline" className="w-full">{t('property_card.view_details')}</Button>
                 </Link>
            </CardFooter>
        )}
    </Card>
  );
}
