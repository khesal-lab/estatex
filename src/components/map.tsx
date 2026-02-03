'use client';

import { useState } from 'react';
import Map, { Marker, Popup, NavigationControl } from 'react-map-gl';
import { MapPin } from 'lucide-react';
import type { Property } from '@/lib/property-data';
import PropertyCard from './property-card';
import { Button } from './ui/button';

interface Props {
  properties: Property[];
}

export default function PropertiesMap({ properties }: Props) {
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);

  const initialViewState = {
    longitude: 51.3890,
    latitude: 35.6892,
    zoom: 11,
  };

  return (
    <div className="w-full h-full">
       <Map
        mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN}
        initialViewState={initialViewState}
        mapStyle="mapbox://styles/mapbox/streets-v11"
        style={{ width: '100%', height: '100%' }}
      >
        <NavigationControl position="top-left" />
        {properties.map((property) => (
          <Marker
            key={property.id}
            longitude={property.location.lng}
            latitude={property.location.lat}
            anchor="bottom"
          >
            <button
              type="button"
              className="transform hover:scale-110 transition-transform"
              onClick={() => setSelectedProperty(property)}
            >
              <MapPin className="w-8 h-8 text-primary fill-current" />
            </button>
          </Marker>
        ))}

        {selectedProperty && (
          <Popup
            longitude={selectedProperty.location.lng}
            latitude={selectedProperty.location.lat}
            onClose={() => setSelectedProperty(null)}
            closeOnClick={false}
            offset={40}
            anchor="bottom"
            className="w-full max-w-sm"
          >
            <div className="w-64">
              <PropertyCard property={selectedProperty} />
            </div>
          </Popup>
        )}
      </Map>
    </div>
  );
}
