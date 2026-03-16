'use server';

/**
 * @fileOverview An AI expert that extracts property details from descriptions, photos, and audio.
 * 
 * This flow performs multimodal extraction to identify technical specifications,
 * location, and generate professional titles and summaries in the user's preferred language.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { AIAnalysisSchema } from '@/lib/property-data';

const ExpertAnalysisInputSchema = z.object({
  description: z.string().optional().describe('The user provided description of the property.'),
  photoDataUris: z.array(z.string()).optional().describe('Photos of the property for visual analysis.'),
  audioDataUri: z.string().optional().describe("A voice recording of the agent describing the property, as a data URI. Expected format: 'data:audio/<mimetype>;base64,<encoded_data>'."),
  preferredLanguage: z.string().describe("The language in which the extracted features and labels should be returned (e.g., 'fa', 'tr', 'en')."),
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
    price: z.number().nullable().describe("Extract total price or monthly rent from text/voice if available."),
    deposit: z.number().nullable(),
    currency: z.string().describe("Currency detected (toman, lira, usd, eur, aed, rub)."),
    size: z.number().nullable().describe("Gross area in m2."),
    netSize: z.number().nullable().describe("Net area in m2."),
    bedrooms: z.number().nullable(),
    bathrooms: z.number().nullable(),
    yearBuilt: z.number().nullable(),
    roomLayout: z.string().nullable().describe("For Turkey: e.g. 2+1, 3+1."),
    floorLevel: z.string().nullable(),
    totalFloors: z.number().nullable(),
    isFurnished: z.boolean().nullable(),
    heatingSystem: z.string().nullable(),
    monthlyFee: z.number().nullable().describe("Aidat in local currency."),
    occupancyStatus: z.string().nullable(),
    deedStatus: z.string().nullable(),
    suitableForCitizenship: z.boolean().nullable(),
    siteInside: z.boolean().nullable(),
  }),

  features: z.object({
    interior: z.array(z.string()).describe("List of interior features in preferredLanguage."),
    exterior: z.array(z.string()).describe("List of exterior features in preferredLanguage."),
    view: z.array(z.string()).describe("List of view features in preferredLanguage."),
  }),

  location: z.object({
    region: z.enum(['iran', 'turkey', 'uae', 'other']),
    lat: z.number(),
    lng: z.number(),
    address: z.string().describe("A human readable address extracted from text or voice."),
  }).nullable(),

  analysis: AIAnalysisSchema,
  summary: LocalizedStringSchema,
  
  missingFields: z.array(z.string()).describe("List of technical keys from 'specs' that were NOT found in the provided media and need to be asked of the user."),
  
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

### LANGUAGE INSTRUCTIONS:
- The user's preferred language is: {{{preferredLanguage}}}.
- IMPORTANT: All strings in the 'features' arrays (interior, exterior, view) MUST be returned in {{{preferredLanguage}}}.
- The 'title', 'description', and 'summary' must be translated into all 5 languages as requested in the schema.

### MULTIMODAL INSTRUCTIONS:
1. **VOICE ANALYSIS:** If an audio recording is provided, listen to it carefully. It is the primary source of truth. Extract all technical details mentioned by the agent.
2. **IMAGE ANALYSIS:** Use the photos to verify features (e.g., if you see a pool, add it to exterior features; if you see a modern kitchen, note high-end materials).
3. **MISSING DATA:** If a critical technical spec (like price, size, bedrooms, bathrooms, yearBuilt, heatingSystem, deedStatus) is NOT mentioned in the audio and NOT visible in the photos, set its value to null and add the key to the 'missingFields' array.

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
