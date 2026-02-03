'use client';

import PropertiesMap from '@/components/map';
import { properties } from '@/lib/property-data';

export default function MapPage() {
  return (
    <div className="h-[calc(100vh-5rem)] w-full relative">
       <h1 className="absolute top-4 left-1/2 -translate-x-1/2 z-10 bg-background/80 backdrop-blur-sm text-primary/80 font-bold text-2xl px-4 py-2 rounded-lg shadow-md">
        نقشه املاک
      </h1>
      <PropertiesMap properties={properties} />
    </div>
  );
}
