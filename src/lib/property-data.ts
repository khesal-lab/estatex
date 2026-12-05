import { Timestamp } from 'firebase/firestore';
import { z } from 'zod';
import type { VisitRequestStatus } from './visit-scheduling';

export const AIAnalysisSchema = z.object({
  studentSuitability: z.number().min(1).max(10).describe('Score (1-10) for suitability for students.'),
  familySuitability: z.number().min(1).max(10).describe('Score (1-10) for suitability for families.'),
  investmentPotential: z.number().min(1).max(10).describe('Score (1-10) for investment potential.'),
  luxuryLevel: z.number().min(1).max(10).describe('Score (1-10) for luxury level.'),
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

export type Property = {
  id: string;
  title: LocalizedString;
  description: LocalizedString;
  aiSummary: LocalizedString;
  
  // Voice AI Integration
  voice_primer: LocalizedString; // 3-second opening line for Voice Agent
  sales_hooks: LocalizedString[]; // Persuasive hooks for the AI agent
  
  // SEO & Discoverability
  search_string: string; // Source string for embedding [Title + Type + Layout + Address + Keywords]
  seo_keywords: LocalizedString;
  
  transactionType: 'sale' | 'rent';
  propertyType: string;
  bedrooms: number;
  bathrooms: number;
  size: number; 
  netSize?: number;
  roomLayout?: string; 
  floorLevel?: string;
  totalFloors?: number;
  heatingSystem?: string;
  heatingFuel?: string;
  monthlyFee?: number; 
  occupancyStatus?: string;
  isFurnished: boolean;
  yearBuilt?: number;
  
  // Turkey Specific Legal
  deedStatus: 'kat_mulkiyeti' | 'kat_irtifaki' | 'arsa_tapulu' | 'hisseli_tapu' | 'mustakil_tapu' | 'null';
  
  loanSuitable?: boolean;
  tradeInAvailable?: boolean;
  siteInside?: boolean;
  balconyCount?: number;
  hasMasterBathroom?: boolean;
  suitableForCitizenship?: boolean;

  price: number; 
  rentPrice?: number; 
  deposit?: number; 
  currency: 'lira' | 'toman' | 'usd' | 'eur' | 'aed' | 'rub' | '';

  imageUrls: string[];
  location: {
    lat: number;
    lng: number;
    address: string;
  } | null;
  region: 'turkey' | 'uae' | 'iran' | 'other';
  
  userId: string;
  createdAt: Timestamp;
  source?: string;
  whatsappIntake?: {
    phoneNumber?: string;
    createdByPhone?: boolean;
    createdAt?: Timestamp;
    messageId?: string;
    requestFingerprint?: string;
  };
  aiAnalysis: AIAnalysis;
  embedding: any; // Stored as VectorValue in Firestore
  
  viewCount: number;
  likeCount: number;
  status: 'published' | 'pending' | 'rejected';
  moderationReason?: string;
  billingMeta?: {
    lastDebitLedgerId?: string;
    expiresAt?: Timestamp;
    lastBilledAction?: 'LISTING_CREATE' | 'LISTING_RENEW' | 'AI_EDIT';
  };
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
  displayName: LocalizedString;
  email: string;
  photoURL: string;
  listingCredits: number;
  createdAt: Timestamp;
  whatsappNumber?: string;
  whatsappVerified?: boolean;
  billing?: {
    planId: 'free' | 'starter' | 'pro';
    subscriptionStatus: 'none' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired';
    lemonCustomerId?: string;
    lemonSubscriptionId?: string;
    billingAnchorDay?: number;
    nextResetAt?: Timestamp;
    trialEndsAt?: Timestamp;
    schemaVersion?: number;
  };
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
  status: VisitRequestStatus;
  preferredDateStart: Timestamp;
  preferredDateEnd: Timestamp;
  preferredTimeStart: string;
  preferredTimeEnd: string;
  timezone: string;
  finalAppointmentAt?: Timestamp | null;
  requestedAt: Timestamp;
  updatedAt: Timestamp;
};
