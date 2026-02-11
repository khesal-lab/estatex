'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { Property } from '@/lib/property-data';
import {
  Card,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2, BedDouble, Bath, Ruler, Heart, ThumbsUp, Scale } from 'lucide-react';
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

const RatingBar = ({ label, score }: { label: string; score: number }) => {
    const maxScore = 10;
    const percentage = (score / maxScore) * 100;
    return (
      <div className="w-full">
        <span className="text-xs text-muted-foreground">{label}</span>
        <div className="w-full bg-muted rounded-full h-2 mt-1">
          <div className="bg-primary h-2 rounded-full" style={{ width: `${percentage}%` }} />
        </div>
      </div>
    );
};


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
  
  const similarityPercentage = property.similarity != null ? Math.round(property.similarity * 100) : null;

  return (
    <Card className="overflow-hidden shadow-md hover:shadow-lg transition-all duration-300 flex flex-col h-full group">
        <CardHeader className="p-0 relative">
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
          
          <div className="flex-grow" />

          <div className="grid grid-cols-2 gap-x-4 mt-4">
            {/* Column 1: Specs */}
            <div className="flex flex-col gap-2 text-sm text-muted-foreground">
              <div className="flex items-center gap-2"><BedDouble className="w-4 h-4 text-primary/80" /><span>{property.bedrooms || 0} {t('property_card.bedrooms')}</span></div>
              <div className="flex items-center gap-2"><Bath className="w-4 h-4 text-primary/80" /><span>{property.bathrooms || 0} {t('property_card.bathrooms')}</span></div>
              <div className="flex items-center gap-2"><Ruler className="w-4 h-4 text-primary/80" /><span>{property.size || 0} m²</span></div>
            </div>

            {/* Column 2: AI Ratings */}
            {property.aiAnalysis && (
              <div className="flex flex-col gap-2 border-s ps-4">
                {property.aiAnalysis.studentSuitability > 0 && <RatingBar label={t('property_card.analysis.student')} score={property.aiAnalysis.studentSuitability} />}
                {property.aiAnalysis.familySuitability > 0 && <RatingBar label={t('property_card.analysis.family')} score={property.aiAnalysis.familySuitability} />}
                {property.aiAnalysis.investmentPotential > 0 && <RatingBar label={t('property_card.analysis.investment')} score={property.aiAnalysis.investmentPotential} />}
                {property.aiAnalysis.luxuryLevel > 0 && <RatingBar label={t('property_card.analysis.luxury')} score={property.aiAnalysis.luxuryLevel} />}
              </div>
            )}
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
                    <Link href={'#'} legacyBehavior>
                        <a title={property.creatorDisplayName}>
                            <Avatar className="h-9 w-9 border-2 border-background">
                                <AvatarImage src={property.creatorPhotoURL} alt={property.creatorDisplayName || 'User'} />
                                <AvatarFallback>{property.creatorDisplayName?.[0]}</AvatarFallback>
                            </Avatar>
                        </a>
                    </Link>
                ) : <div className="h-9 w-9" />}
            </CardFooter>
        )}
    </Card>
  );
}
