'use client';

import { useState } from 'react';
import Map, { Marker, Popup, NavigationControl } from 'react-map-gl';
import { MapPin } from 'lucide-react';
import type { Property } from '@/lib/property-data';
import PropertyCard from './property-card';

interface Props {
  properties: Property[];
  token: string;
}

export default function PropertiesMap({ properties, token }: Props) {
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);

  const initialViewState = {
    longitude: 51.3890,
    latitude: 35.6892,
    zoom: 11,
  };

  return (
    <div className="w-full h-full">
       <Map
        mapboxAccessToken={token}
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
