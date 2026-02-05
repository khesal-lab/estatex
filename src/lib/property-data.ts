import { Timestamp } from 'firebase/firestore';
import { z } from 'zod';

export const AIAnalysisSchema = z.object({
  studentSuitability: z.number().describe('Score (1-10) for suitability for students.'),
  familySuitability: z.number().describe('Score (1-10) for suitability for families.'),
  investmentPotential: z.number().describe('Score (1-10) for investment potential.'),
  luxuryLevel: z.number().describe('Score (1-10) for luxury level.'),
});

export type AIAnalysis = z.infer<typeof AIAnalysisSchema>;

export type Property = {
  id: string;
  title: string;
  price: number;
  imageUrl?: string; // from placeholder
  imageDataUris?: string[]; // from firestore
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
  aiAnalysis?: AIAnalysis;
  aiSummary?: string;
};
