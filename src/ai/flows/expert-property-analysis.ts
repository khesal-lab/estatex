'use server';

/**
 * @fileOverview An AI expert that extracts property details from descriptions and photos.
 * 
 * This flow performs multimodal extraction to identify technical specifications,
 * location, and generate professional titles and summaries.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { AIAnalysisSchema } from '@/lib/property-data';

const ExpertAnalysisInputSchema = z.object({
  description: z.string().describe('The user provided description of the property.'),
  photoDataUris: z.array(z.string()).optional().describe('Photos of the property for visual analysis.'),
});
export type ExpertAnalysisInput = z.infer<typeof ExpertAnalysisInputSchema>;

const LocalizedStringSchema = z.object({
    fa: z.string(),
    en: z.string(),
    ar: z.string(),
    tr: z.string(),
    ru: z.string(),
});

const ExpertAnalysisOutputSchema = z.object({
  title: LocalizedStringSchema.describe("A professional, catchy marketing title generated in all languages."),
  description: LocalizedStringSchema.describe("A refined, professional description based on the user's input."),
  
  specs: z.object({
    transactionType: z.enum(['sale', 'rent']),
    propertyType: z.string(),
    price: z.number().optional().describe("Extract total price or monthly rent from text if available."),
    deposit: z.number().optional(),
    currency: z.string().describe("Currency detected (toman, lira, usd, eur, aed, rub)."),
    size: z.number().describe("Gross area in m2."),
    netSize: z.number().optional().describe("Net area in m2."),
    bedrooms: z.number(),
    bathrooms: z.number(),
    yearBuilt: z.number().optional(),
    roomLayout: z.string().optional().describe("For Turkey: e.g. 2+1, 3+1."),
    floorLevel: z.string().optional(),
    totalFloors: z.number().optional(),
    isFurnished: z.boolean(),
    heatingSystem: z.string().optional(),
    monthlyFee: z.number().optional().describe("Aidat in local currency."),
    occupancyStatus: z.string().optional(),
    deedStatus: z.string().optional(),
    suitableForCitizenship: z.boolean().optional(),
    reraPermitNumber: z.string().optional(),
    siteInside: z.boolean().optional(),
  }),

  features: z.object({
    interior: z.array(z.string()),
    exterior: z.array(z.string()),
    view: z.array(z.string()),
  }),

  location: z.object({
    region: z.enum(['iran', 'turkey', 'uae', 'other']),
    lat: z.number(),
    lng: z.number(),
    address: z.string().describe("A human readable address extracted from text."),
  }).nullable(),

  analysis: AIAnalysisSchema,
  summary: LocalizedStringSchema,
  moderation: z.object({
    isApproved: z.boolean(),
    reason: z.string().optional(),
  })
});
export type ExpertAnalysisOutput = z.infer<typeof ExpertAnalysisOutputSchema>;

export async function expertPropertyAnalysis(
  input: ExpertAnalysisInput
): Promise<ExpertAnalysisOutput> {
  return expertPropertyAnalysisFlow(input);
}

const prompt = ai.definePrompt({
  name: 'expertPropertyAnalysisPrompt',
  input: {schema: ExpertAnalysisInputSchema},
  output: {schema: ExpertAnalysisOutputSchema},
  prompt: `You are a world-class real estate expert and data extractor.

### TASK:
Analyze the provided description and photos to extract a structured JSON representation of the property.

### EXTRACTION RULES:
1. **LOCATION:** Extract the exact location from the text. If a neighborhood or city is mentioned, find its latitude/longitude.
2. **SPECS:** Extract all technical details (Metrekare, Room Layout, Heat, Floor, etc.). For Turkey, prioritize fields like "Aidat" and "Net m2".
3. **TITLES:** Do NOT use the user's raw input as title. Instead, generate a professional, SEO-friendly title like "Luxury 2+1 Apartment with Sea View in Alanya" based on the specs.
4. **TRANSLATION:** Provide titles, summaries, and descriptions in: Persian (fa), English (en), Arabic (ar), Turkish (tr), and Russian (ru).
5. **IMAGE ANALYSIS:** Use the photos to verify features (e.g., if you see a pool, add it to exterior features; if you see high-end kitchen, add it to interior).

### INPUT DATA:
User Description: {{{description}}}

{{#if photoDataUris}}
Photos for visual verification:
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Return the result as a single JSON object matching the output schema.`,
});

const expertPropertyAnalysisFlow = ai.defineFlow(
  {
    name: 'expertPropertyAnalysisFlow',
    inputSchema: ExpertAnalysisInputSchema,
    outputSchema: ExpertAnalysisOutputSchema,
  },
  async input => {
    const result = await prompt(input);
    if (!result || !result.output) {
      throw new Error('AI extraction failed.');
    }
    return result.output;
  }
);
