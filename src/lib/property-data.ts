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

// A list of predefined locations to avoid randomness during server/client rendering.
const locations = [
    { lat: 35.7219, lng: 51.3347 },
    { lat: 35.7324, lng: 51.3550 },
    { lat: 35.7088, lng: 51.3871 },
    { lat: 35.7551, lng: 51.4023 },
    { lat: 35.6998, lng: 51.3331 },
    { lat: 35.7612, lng: 51.4235 },
    { lat: 35.7156, lng: 51.2987 },
    { lat: 35.7289, lng: 51.4518 },
];

export const properties: Property[] = data.properties.map((p, index) => ({
  ...p,
  location: locations[index % locations.length],
}));
