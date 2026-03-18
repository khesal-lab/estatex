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
  audioDataUri: z.string().optional().describe("A voice recording of the agent describing the property, as a data URI."),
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
  title: LocalizedStringSchema.describe("A direct translation of the user's title. DO NOT rewrite for marketing, just translate accurately."),
  description: LocalizedStringSchema.describe("A professional translation of the user's input."),
  
  category: z.object({
    main: z.enum(['konut', 'is_yeri', 'arsa']),
    sub: z.string().describe("Specific type key: e.g. daire, rezidans, villa, ofis, dukkan, tarla, etc."),
  }),

  specs: z.object({
    transactionType: z.enum(['sale', 'rent']),
    price: z.number().nullable(),
    deposit: z.number().nullable(),
    currency: z.string().describe("Detected currency: toman, lira, usd, eur, aed, rub."),
    size: z.number().nullable().describe("Gross area in m2 (Brüt)."),
    netSize: z.number().nullable().describe("Net area in m2."),
    roomLayout: z.string().nullable().describe("Room configuration key: e.g. 1+0, 2+1, 3+1."),
    bedrooms: z.number().nullable(),
    bathrooms: z.number().nullable(),
    yearBuilt: z.number().nullable().describe("Full calendar year (e.g., 2020). DO NOT use building age."),
    floorLevel: z.string().nullable(),
    totalFloors: z.number().nullable(),
    heatingSystem: z.string().nullable().describe("Key: kombi, merkezi, yerden_isitma, klima, dogalgaz_sobasi, gunes_enerjisi, isi_pompasi."),
    heatingFuel: z.string().nullable().describe("e.g. gas, electric."),
    isFurnished: z.boolean().nullable(),
    occupancyStatus: z.string().nullable().describe("Key: bos, kiracili, mulk_sahibi."),
    deedStatus: z.string().nullable().describe("Key: kat_mulkiyeti, kat_irtifaki, arsa_tapulu, hisseli_tapu, mustakil_tapu."),
    monthlyFee: z.number().nullable().describe("Aidat in local currency."),
    loanSuitable: z.boolean().nullable(),
    tradeInAvailable: z.boolean().nullable(),
    siteInside: z.boolean().nullable(),
    balconyCount: z.number().nullable(),
    hasMasterBathroom: z.boolean().nullable(),
    
    // Land Specifics
    landConstructionPermitRatio: z.string().nullable().describe("Kaks / Taks."),
    landInfrastructureStatus: z.string().nullable().describe("Electricity, water, road access."),
    
    // Commercial Specifics
    ceilingHeight: z.string().nullable(),
    frontageWidth: z.string().nullable(),
  }),

  features: z.object({
    interior: z.array(z.string()).describe("List of interior features in preferredLanguage."),
    exterior: z.array(z.string()).describe("List of exterior/site features in preferredLanguage."),
    view: z.array(z.string()).describe("List of view features in preferredLanguage."),
  }),

  location: z.object({
    region: z.enum(['iran', 'turkey', 'uae', 'other']),
    lat: z.number(),
    lng: z.number(),
    address: z.string().describe("Human readable address."),
  }).nullable(),

  analysis: AIAnalysisSchema,
  summary: LocalizedStringSchema,
  
  missingFields: z.array(z.string()).describe("List of technical keys from 'specs' NOT found in media. CRITICAL: Include: size, netSize, yearBuilt, deedStatus, monthlyFee, heatingSystem, bathrooms, roomLayout, floorLevel, totalFloors, occupancyStatus if missing."),
  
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
  prompt: `You are a world-class real estate data extractor specialized in Turkey and UAE markets.

### TASK:
Extract structured data from the provided text, photos, and/or voice.

### CRITICAL INSTRUCTION ON MISSING DATA:
If any field in 'specs' or 'location' is not mentioned or cannot be identified from the media, you MUST return 'null' for that field. 
DO NOT return strings like "unknown", "N/A", or "0" if the value is truly unknown.

### CATEGORY TREE (Use these keys for 'sub'):
1. konut: daire, rezidans, villa, mustakil_ev, yali, ciftlik_evi, prefabrik_ev, koy_evi.
2. is_yeri: ofis, dukkan, komple_bina, fabrika, depo, akaryakit_istasyonu, turistik_tesis.
3. arsa: konut_imarli, ticari_imarli, tarla, bahce, sanayi_imarli.

### SPECS KEYS:
- heatingSystem: kombi, merkezi, yerden_isitma, klima, dogalgaz_sobasi, gunes_enerjisi, isi_pompasi.
- occupancyStatus: bos, kiracili, mulk_sahibi.
- deedStatus: kat_mulkiyeti, kat_irtifaki, arsa_tapulu, hisseli_tapu, mustakil_tapu.
- yearBuilt: Always return the full calendar year (e.g., 2018).

### SPECIFIC INSTRUCTIONS:
- TRANSLATION ONLY: For 'title', simply translate the user's input into all 5 languages. Do not improve or change the meaning.
- MULTIMODAL ANALYSIS:
    1. VOICE/TEXT: This is your primary source for specific values (price, size, year).
    2. IMAGES: Use photos to detect visual features NOT mentioned in the voice. Look for:
       - Interior: Kitchen type (open/closed), balcony presence, master bathroom, built-in wardrobes, ceiling spotlights, parquet floors.
       - Exterior: Pool (indoor/outdoor), security cameras, garden, playground, parking (open/covered), building facade type.
       - View: Sea view, city skyline, forest, pool view.
- MISSING DATA: If any technical spec is missing, add the key to 'missingFields'.
- LANGUAGE: Return all feature names in {{{preferredLanguage}}}.

INPUT:
Description: {{{description}}}
{{#if audioDataUri}}Voice: {{media url=audioDataUri}}{{/if}}
{{#if photoDataUris}}{{#each photoDataUris}}Photo: {{media url=this}}
{{/each}}{{/if}}

Return JSON.`,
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
