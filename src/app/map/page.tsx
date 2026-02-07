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
        <div className="w-full h-full bg-muted flex flex-col justify-center items-center text-center p-4 relative">
            <MapPin className="w-24 h-24 text-muted-foreground/20" />
            <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col justify-center items-center text-center p-4">
                <h2 className="text-2xl font-bold mb-2">{t('map.token_not_found_title')}</h2>
                <p className="text-muted-foreground max-w-md">
                    {t('map.token_not_found_description_p1')}
                    <a href="https://mapbox.com" target="_blank" rel="noopener noreferrer" className="text-primary underline">Mapbox</a>
                    {t('map.token_not_found_description_p2')}
                    <code>.env</code>
                    {t('map.token_not_found_description_p3')}
                    <code>NEXT_PUBLIC_MAPBOX_TOKEN</code>
                    {t('map.token_not_found_description_p4')}
                </p>
            </div>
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
