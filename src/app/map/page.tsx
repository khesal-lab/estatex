'use client';

import PropertiesMap from '@/components/map';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useFirestore } from '@/firebase/provider';
import { Property } from '@/lib/property-data';
import { collection } from 'firebase/firestore';
import { useMemo } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { useLanguage } from '@/context/language-context';

export default function MapPage() {
  const firestore = useFirestore();
  const { t } = useLanguage();
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties, isLoading } = useCollection<Property>(propertiesRef);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  const propertiesWithLocation = useMemo(() => {
    if (!allProperties) return [];
    // Filter properties to only include ones that have a location.
    return allProperties.filter(p => p.location && p.location.lat && p.location.lng);
  }, [allProperties]);

  if (!mapboxToken || mapboxToken === 'YOUR_MAPBOX_TOKEN_HERE' || mapboxToken === '') {
    return (
      <div className="fixed top-16 left-0 right-0 bottom-20">
        <div className="w-full h-full bg-muted flex flex-col justify-center items-center text-center p-4">
          <MapPin className="w-24 h-24 text-muted-foreground/20" />
          <h2 className="text-2xl font-bold mt-4">{t('map.unavailable_title')}</h2>
          <p className="text-muted-foreground max-w-md mt-2">
            {t('map.unavailable_description')}
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="fixed top-16 left-0 right-0 bottom-20 flex justify-center items-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  
  return (
    <div className="fixed top-16 left-0 right-0 bottom-20">
      <PropertiesMap properties={propertiesWithLocation || []} token={mapboxToken} />
    </div>
  );
}
