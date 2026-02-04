import { Timestamp } from 'firebase/firestore';

export type Property = {
  id: string;
  title: string;
  price: number;
  imageUrl?: string; // from placeholder
  imageUrls?: string[]; // from firestore
  imageHint?: string;
  aiBadges?: string[]; // from placeholder
  features?: string[]; // from firestore
  description?: string;
  location?: {
    lat: number;
    lng: number;
  };
  userId: string;
  createdAt: Timestamp;
};
