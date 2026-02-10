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
  price: number;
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
  embedding?: number[];
};
