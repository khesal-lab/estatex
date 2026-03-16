import { Timestamp } from 'firebase/firestore';
import { z } from 'zod';

export const AIAnalysisSchema = z.object({
  studentSuitability: z.number().describe('Score (1-10) for suitability for students.'),
  familySuitability: z.number().describe('Score (1-10) for suitability for families.'),
  investmentPotential: z.number().describe('Score (1-10) for investment potential.'),
  luxuryLevel: z.number().describe('Score (1-10) for luxury level.'),
});

export type AIAnalysis = z.infer<typeof AIAnalysisSchema>;

export type LocalizedString = {
  fa: string;
  en: string;
  ar: string;
  tr: string;
  ru: string;
};

export type LocalizedStringArray = {
  fa: string[];
  en: string[];
  ar: string[];
  tr: string[];
  ru: string[];
};

export type Property = {
  id: string;
  title: LocalizedString;
  transactionType: 'sale' | 'rent';
  propertyType: 'apartment' | 'villa' | 'office' | 'shop' | 'land' | 'garden' | 'farm' | 'warehouse';
  bedrooms: number;
  bathrooms: number;
  size: number; // Gross size
  netSize?: number; // Net size (Specific to regions like Turkey)
  roomLayout?: string; // Room layout format like "2+1" (Specific to Turkey)
  floorLevel?: string;
  totalFloors?: number;
  heatingSystem?: string;
  monthlyFee?: number; // Aidat
  occupancyStatus?: string;
  isFurnished: boolean;
  yearBuilt?: number;
  deedStatus?: 'ready' | 'under_construction' | 'not_applicable';
  suitableForCitizenship?: boolean;
  reraPermitNumber?: string;
  
  price: number; // Sale price
  rentPrice?: number; // Rent price per month
  deposit?: number; // Security deposit

  currency: 'toman' | 'lira' | 'usd' | 'eur' | 'aed' | 'rub';
  imageUrl?: string; // from placeholder
  imageUrls?: string[]; // from firestore
  imageHint?: string;
  aiBadges?: string[]; // from placeholder
  features?: LocalizedStringArray;
  description?: LocalizedString;
  location?: {
    lat: number;
    lng: number;
  };
  userId: string;
  createdAt: Timestamp;
  aiAnalysis?: AIAnalysis;
  aiSummary?: LocalizedString;
  // Embedding is stored as a string to bypass Firestore Security Rules nesting limits
  embedding?: string | { values: number[] } | number[];
  viewCount?: number;
  likeCount?: number;
  
  // Moderation fields
  status: 'published' | 'pending' | 'rejected';
  moderationReason?: string;
};

export type Story = {
  id: string;
  userId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  createdAt: Timestamp;
  expiresAt: Timestamp;
};

export type User = {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
};

export type VoucherCode = {
  id: string;
  credits: number;
  isUsed: boolean;
  usedBy: string | null;
  createdAt: Timestamp;
};

export type VisitRequest = {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyOwnerId: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled';
  requestedAt: Timestamp;
  updatedAt: Timestamp;
};
