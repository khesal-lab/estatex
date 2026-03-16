'use server';

/**
 * @fileOverview An AI expert that extracts property details from descriptions, photos, and audio.
 * 
 * This flow performs multimodal extraction to identify technical specifications,
 * location, and generate professional titles and summaries.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { AIAnalysisSchema } from '@/lib/property-data';

const ExpertAnalysisInputSchema = z.object({
  description: z.string().optional().describe('The user provided description of the property.'),
  photoDataUris: z.array(z.string()).optional().describe('Photos of the property for visual analysis.'),
  audioDataUri: z.string().optional().describe("A voice recording of the agent describing the property, as a data URI. Expected format: 'data:audio/<mimetype>;base64,<encoded_data>'."),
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
  title: LocalizedStringSchema.describe("A professional, catchment marketing title generated in all languages based on user input."),
  description: LocalizedStringSchema.describe("A refined, professional description based on the user's input (text or voice)."),
  
  specs: z.object({
    transactionType: z.enum(['sale', 'rent']),
    propertyType: z.string(),
    price: z.number().optional().describe("Extract total price or monthly rent from text/voice if available."),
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
    address: z.string().describe("A human readable address extracted from text or voice."),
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
Analyze the provided information (text description, photos, and/or voice recording) to extract a structured JSON representation of the property.

### MULTIMODAL INSTRUCTIONS:
1. **VOICE ANALYSIS:** If an audio recording is provided, listen to it carefully. It is the primary source of truth. Extract all technical details mentioned by the agent.
2. **TEXT ANALYSIS:** If a description is provided, use it to supplement or clarify information.
3. **IMAGE ANALYSIS:** Use the photos to verify features (e.g., if you see a pool, add it to exterior features; if you see a modern kitchen, note high-end materials).
4. **LOCALIZE TITLE:** Translate the title into all required languages. Do not write a new creative title; translate the one provided by the user. If no title is provided, generate a professional one based on the facts.
5. **LOCATION:** Extract the address and coordinates from the voice or text.

### INPUT DATA:
User Description: {{{description}}}

{{#if audioDataUri}}
Voice Recording: {{media url=audioDataUri}}
{{/if}}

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
