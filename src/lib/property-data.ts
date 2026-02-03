import data from './placeholder-images.json';

export type Property = {
  id: string;
  title: string;
  price: string;
  imageUrl: string;
  imageHint: string;
  aiBadges: string[];
  description?: string;
  location: {
    lat: number;
    lng: number;
  };
};

export const properties: Property[] = data.properties.map(p => ({
  ...p,
  // Add random location for demo purposes
  location: {
    lat: 35.7219 + (Math.random() - 0.5) * 0.1,
    lng: 51.3347 + (Math.random() - 0.5) * 0.2,
  },
}));
