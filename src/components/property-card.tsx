import Image from 'next/image';
import Link from 'next/link';
import type { Property } from '@/lib/property-data';
import {
  Card,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type PropertyCardProps = {
  property: Property;
};

export default function PropertyCard({ property }: PropertyCardProps) {
  const imageUrl = property.imageUrl || (property.imageUrls && property.imageUrls[0]) || 'https://placehold.co/600x400';
  const badges = property.aiBadges || property.features || [];

  const formattedPrice = property.price > 0 
    ? `${new Intl.NumberFormat('fa-IR').format(property.price)} تومان`
    : 'قیمت توافقی';

  return (
    <Card className="overflow-hidden shadow-md hover:shadow-lg transition-all duration-300 flex flex-col h-full group">
      <Link href={`/property/${property.id}`} className="flex flex-col h-full">
        <div className="relative w-full h-48">
          <Image
            src={imageUrl}
            alt={property.title}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover group-hover:scale-105 transition-transform duration-300"
            data-ai-hint={property.imageHint}
          />
        </div>
        <div className="flex flex-col flex-grow">
          <CardContent className="p-4 flex-grow">
            <h3 className="font-bold text-lg leading-tight truncate">{property.title}</h3>
            <p className="text-teal-600 font-semibold mt-1">{formattedPrice}</p>
          </CardContent>
          <CardFooter className="p-2 flex-wrap gap-2">
            {badges.map((badge, index) => (
              <Badge key={index} variant="secondary" className="text-xs">
                {badge}
              </Badge>
            ))}
          </CardFooter>
        </div>
      </Link>
    </Card>
  );
}
