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
  de: string;
  uk: string;
};

export type LocalizedStringArray = {
  fa: string[];
  en: string[];
  ar: string[];
  tr: string[];
  ru: string[];
  de: string[];
  uk: string[];
};

export type Property = {
  id: string;
  title: LocalizedString;
  transactionType: 'sale' | 'rent';
  propertyType: string;
  bedrooms: number;
  bathrooms: number;
  size: number; // Gross size
  netSize?: number; // Net size
  roomLayout?: string; // e.g. "2+1"
  floorLevel?: string;
  totalFloors?: number;
  heatingSystem?: string;
  heatingFuel?: string;
  monthlyFee?: number; // Aidat
  occupancyStatus?: string;
  isFurnished: boolean;
  yearBuilt?: number;
  deedStatus?: string;
  loanSuitable?: boolean;
  tradeInAvailable?: boolean;
  siteInside?: boolean;
  balconyCount?: number;
  hasMasterBathroom?: boolean;
  
  // Specific for Land
  landConstructionPermitRatio?: string; // Kaks/Taks
  landInfrastructureStatus?: string; // Water, Electric, etc.
  
  // Specific for Commercial
  ceilingHeight?: string;
  frontageWidth?: string;

  // Features are now multilingual objects
  interiorFeatures?: LocalizedString[];
  exteriorFeatures?: LocalizedString[];
  viewFeatures?: LocalizedString[];

  price: number; // Sale price
  rentPrice?: number; // Rent price per month
  deposit?: number; // Security deposit

  currency: string;
  imageUrls?: string[];
  description?: LocalizedString;
  location?: {
    lat: number;
    lng: number;
    address?: string;
  };
  region?: 'iran' | 'turkey' | 'uae' | 'other';
  userId: string;
  createdAt: Timestamp;
  aiAnalysis?: AIAnalysis;
  aiSummary?: LocalizedString;
  embedding?: string;
  viewCount?: number;
  likeCount?: number;
  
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
