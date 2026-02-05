'use client';

import PropertiesMap from '@/components/map';
import { useCollection, useFirestore } from '@/firebase';
import { Property } from '@/lib/property-data';
import { collection } from 'firebase/firestore';
import { useMemo } from 'react';
import { Loader2 } from 'lucide-react';

export default function MapPage() {
  const firestore = useFirestore();
  const propertiesRef = useMemo(() => collection(firestore, 'properties'), [firestore]);
  const { data: allProperties, isLoading } = useCollection<Property>(propertiesRef);

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  const propertiesWithLocation = useMemo(() => {
    if (!allProperties) return [];
    // Filter properties to only include ones that have a location.
    return allProperties.filter(p => p.location && p.location.lat && p.location.lng);
  }, [allProperties]);

  if (!mapboxToken || mapboxToken === 'YOUR_MAPBOX_TOKEN_HERE') {
    return (
      <div className="flex flex-col justify-center items-center h-[calc(100vh-9rem)] text-center p-4">
        <h2 className="text-2xl font-bold mb-2">توکن Mapbox یافت نشد</h2>
        <p className="text-muted-foreground max-w-md">
          برای نمایش نقشه، لطفا یک توکن از سایت <a href="https://mapbox.com" target="_blank" rel="noopener noreferrer" className="text-primary underline">Mapbox</a> دریافت کرده و آن را در فایل `.env` با کلید `NEXT_PUBLIC_MAPBOX_TOKEN` قرار دهید.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-[calc(100vh-9rem)]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  
  return (
    <div className="h-full w-full relative">
      <PropertiesMap properties={propertiesWithLocation || []} token={mapboxToken} />
    </div>
  );
}
