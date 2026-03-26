'use server';
import { config } from 'dotenv';
config();

import '@/ai/flows/analyze-property-image.ts';
import '@/ai/flows/generate-embedding.ts';
import '@/ai/flows/property-chat.ts';
import '@/ai/flows/expert-property-analysis.ts';
import '@/ai/flows/geocode-property-description.ts';
import '@/ai/flows/estimate-property-price.ts';
import '@/ai/flows/voice-search-flow.ts';
import '@/ai/flows/sync-property-translations.ts';
