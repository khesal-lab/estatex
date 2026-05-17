'use server';

/**
 * @fileOverview MakanX Expert AI Analysis Flow (v2026).
 * Performs multimodal extraction for 7 languages and Voice AI preparation.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { AIAnalysisSchema } from '@/lib/property-data';

const LocalizedStringSchema = z.object({
    fa: z.string(),
    en: z.string(),
    ar: z.string(),
    tr: z.string(),
    ru: z.string(),
    de: z.string(),
    uk: z.string(),
});

const ExpertAnalysisInputSchema = z.object({
  description: z.string().optional().describe('Text description provided by the agent.'),
  photoDataUris: z.array(z.string()).optional().describe('Photos for visual validation.'),
  audioDataUri: z.string().optional().describe("Voice recording from the real estate agent."),
  preferredLanguage: z.string().describe("Source language code (e.g., 'fa')."),
});
export type ExpertAnalysisInput = z.infer<typeof ExpertAnalysisInputSchema>;

const ExpertAnalysisOutputSchema = z.object({
  title: LocalizedStringSchema,
  description: LocalizedStringSchema,
  summary: LocalizedStringSchema,
  
  // Voice Agent Assets
  voice_primer: LocalizedStringSchema.describe("A catchy 3-second opening line for a voice AI call."),
  sales_hooks: z.array(LocalizedStringSchema).describe("Persuasive bullet points for the AI agent to mention."),
  
  // SEO & Hybrid Search
  search_string: z.string().describe("Title + Type + Layout + Address + Key Amenities for high-quality embedding."),
  seo_keywords: LocalizedStringSchema,

  category: z.object({
    main: z.enum(['konut', 'is_yeri', 'arsa']),
    sub: z.string(),
  }),

  specs: z.object({
    transactionType: z.enum(['sale', 'rent']),
    price: z.number().nullable(),
    deposit: z.number().nullable(),
    currency: z.enum(['lira', 'toman', 'usd', 'eur', 'aed', 'rub']).describe("The currency code."),
    size: z.number().nullable(),
    netSize: z.number().nullable(),
    roomLayout: z.string().nullable().describe("e.g. 1+1, 2+1"),
    bedrooms: z.number().nullable(),
    bathrooms: z.number().nullable(),
    yearBuilt: z.number().nullable(),
    floorLevel: z.string().nullable(),
    totalFloors: z.number().nullable(),
    heatingSystem: z.string().nullable(),
    isFurnished: z.boolean().nullable(),
    occupancyStatus: z.string().nullable(),
    deedStatus: z.enum(['kat_mulkiyeti', 'kat_irtifaki', 'arsa_tapulu', 'hisseli_tapu', 'mustakil_tapu', 'null']),
    monthlyFee: z.number().nullable(),
    loanSuitable: z.boolean().nullable(),
    tradeInAvailable: z.boolean().nullable(),
    siteInside: z.boolean().nullable(),
    suitableForCitizenship: z.boolean().nullable(),
  }),

  features: z.object({
    interior: z.array(LocalizedStringSchema),
    exterior: z.array(LocalizedStringSchema),
    view: z.array(LocalizedStringSchema),
  }),

  location: z.object({
    region: z.enum(['iran', 'turkey', 'uae', 'other']),
    lat: z.number(),
    lng: z.number(),
    address: z.string(),
  }).nullable(),

  analysis: AIAnalysisSchema,
  missingFields: z.array(z.string()).describe("List of fields that were not found in the input."),
  moderation: z.object({
    isApproved: z.boolean(),
    reason: z.string().optional(),
  })
});
export type ExpertAnalysisOutput = z.infer<typeof ExpertAnalysisOutputSchema>;

export async function expertPropertyAnalysis(input: ExpertAnalysisInput): Promise<ExpertAnalysisOutput> {
  return expertPropertyAnalysisFlow(input);
}

const prompt = ai.definePrompt({
  name: 'expertPropertyAnalysisPromptV2026',
  input: {schema: ExpertAnalysisInputSchema},
  output: {schema: ExpertAnalysisOutputSchema},
  prompt: `You are the Lead Real Estate Analyst for MakanX (Turkey/UAE Market).
  
### YOUR MISSION:
Extract structured data from the provided media (text, voice, photos) and prepare it for a 7-language hybrid search engine and a Voice AI Agent.

### MULTILINGUAL RULES:
For every field of type 'LocalizedString', provide accurate professional translations for: fa, en, tr, ru, ar, de, uk.

### VOICE AI PREPARATION:
- 'voice_primer': Create a compelling 3-second opening hook (e.g., "Looking for a luxury villa with sea view in Alanya?").
- 'sales_hooks': 3 persuasive points the AI agent can use to close the lead.

### SEARCH OPTIMIZATION:
- 'search_string': Construct a high-intent string: [Title] in [Location] with [RoomLayout] [PropertyType]. Include 3 top amenities and localized SEO keywords.
- 'seo_keywords': Comma separated real-estate SEO keywords for each language.

### PRICING & CURRENCY:
- If price is not mentioned, set to 0.
- Select currency from [lira, toman, usd, eur, aed, rub] based on the property location (e.g., Turkey -> lira, UAE -> aed, Iran -> toman).

### LEGAL & REGIONAL:
- 'deedStatus': Map strictly to: kat_mulkiyeti (Ready/Iskan), kat_irtifaki (Under construction), arsa_tapulu (Land share), hisseli_tapu (Shared), mustakil_tapu (Detached).
- 'region': Must be one of [turkey, uae, iran, other].

INPUT:
Description: {{{description}}}
{{#if audioDataUri}}Voice Note Provided.{{/if}}
{{#if photoDataUris}}Photos Provided.{{/if}}

Return strictly JSON.`,
});

const expertPropertyAnalysisFlow = ai.defineFlow(
  {
    name: 'expertPropertyAnalysisFlow',
    inputSchema: ExpertAnalysisInputSchema,
    outputSchema: ExpertAnalysisOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    if (!output) throw new Error('AI extraction failed.');
    return output;
  }
);