import data from './placeholder-images.json';

export type Property = {
  id: string;
  title: string;
  price: string;
  imageUrl: string;
  imageHint: string;
  aiBadges: string[];
};

export const properties: Property[] = data.properties;
