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
import { Pencil, Trash2 } from 'lucide-react';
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

  // اولویت را به آرایه ای که در تصویر دیتابیس دیدیم بدهید
  const imageUrl = (property.imageUrls && property.imageUrls.length > 0) 
    ? property.imageUrls[0] 
    : (property.imageUrl || 'https://placehold.co/600x400?text=No+Image');

  const formattedPrice = property.price > 0
    ? `${new Intl.NumberFormat(locale).format(property.price)} ${t(`currencies.${property.currency || 'toman'}`)}`
    : t('property_card.negotiable');
  
  const analysisData = property.aiAnalysis ? [
      { category: t('property_card.analysis.student'), value: property.aiAnalysis.studentSuitability, fullMark: 10 },
      { category: t('property_card.analysis.family'), value: property.aiAnalysis.familySuitability, fullMark: 10 },
      { category: t('property_card.analysis.investment'), value: property.aiAnalysis.investmentPotential, fullMark: 10 },
      { category: t('property_card.analysis.luxury'), value: property.aiAnalysis.luxuryLevel, fullMark: 10 },
  ] : [];

  const similarityPercentage = property.similarity != null ? Math.round(property.similarity * 100) : null;

  return (
    <Card className="overflow-hidden shadow-md hover:shadow-lg transition-all duration-300 flex flex-col h-full group relative">
        {property.creatorPhotoURL && (
          <div className="z-10 absolute top-3 right-3" title={property.creatorDisplayName}>
            <Avatar className="h-9 w-9 border-2 border-background shadow-sm">
                <AvatarImage src={property.creatorPhotoURL} alt={property.creatorDisplayName || 'User'} />
                <AvatarFallback>{property.creatorDisplayName?.[0]}</AvatarFallback>
            </Avatar>
          </div>
        )}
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
        <div className="p-4 flex flex-col flex-grow">
          <h3 className="font-bold text-lg leading-tight truncate">
            <Link href={`/property/${property.id}`} className="hover:underline">{title}</Link>
          </h3>
          <p className="text-teal-600 font-semibold mt-1">{formattedPrice}</p>
          
          {property.aiAnalysis && analysisData.length > 0 && (
            <div className="flex-grow mt-4">
              <ChartContainer config={chartConfig} className="h-40 w-full">
                <ResponsiveContainer>
                  <RadarChart data={analysisData} margin={{ top: 10, right: 20, bottom: 0, left: 20 }}>
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent indicator="dot" />}
                    />
                    <PolarGrid />
                    <PolarAngleAxis dataKey="category" className="text-xs" />
                    <PolarRadiusAxis domain={[0, 10]} angle={45} className="text-xs" axisLine={false} />
                    <Radar
                      name="تحلیل"
                      dataKey="value"
                      fill="var(--color-value)"
                      fillOpacity={0.6}
                      stroke="var(--color-value)"
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          )}
        </div>
        
        {property.features?.[language] && property.features[language].length > 0 && !onEdit && (
            <CardFooter className="p-2 pt-0 flex-wrap gap-2 justify-center">
                {property.features[language].slice(0, 4).map((badge, index) => (
                <Badge key={index} variant="secondary" className="text-xs">
                    {badge}
                </Badge>
                ))}
            </CardFooter>
        )}

        {onEdit && onDelete && (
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
        )}
    </Card>
  );
}
