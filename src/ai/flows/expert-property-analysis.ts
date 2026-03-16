'use server';

/**
 * @fileOverview An AI expert that analyzes property details to provide scores, summaries, and performs moderation checks.
 *
 * - expertPropertyAnalysis - A function that performs the expert analysis and moderation.
 * - ExpertAnalysisInput - The input type for the function.
 * - ExpertAnalysisOutput - The return type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'zod';
import { AIAnalysisSchema } from '@/lib/property-data';

const ExpertAnalysisInputSchema = z.object({
  title: z.string(),
  description: z.string(),
  price: z.number(),
  currency: z.string(),
  propertyType: z.string().optional(),
  size: z.number().optional(),
  yearBuilt: z.number().optional(),
  bedrooms: z.number().optional(),
  bathrooms: z.number().optional(),
  isFurnished: z.boolean().optional(),
  location: z.object({
    lat: z.number(),
    lng: z.number(),
  }).optional(),
  photoDataUris: z
    .array(z.string().describe('A photo of the property as a data URI.'))
    .optional(),
});
export type ExpertAnalysisInput = z.infer<typeof ExpertAnalysisInputSchema>;


const LocalizedStringSchema = z.object({
    fa: z.string().optional(),
    en: z.string().optional(),
    ar: z.string().optional(),
    tr: z.string().optional(),
    ru: z.string().optional(),
});

const LocalizedStringArraySchema = z.object({
    fa: z.array(z.string()).optional(),
    en: z.array(z.string()).optional(),
    ar: z.array(z.string()).optional(),
    tr: z.array(z.string()).optional(),
    ru: z.array(z.string()).optional(),
});

const ModerationSchema = z.object({
  isApproved: z.boolean().describe("Whether the listing is approved for immediate publication. False if it contains violations."),
  reason: z.string().optional().describe("A professional reason in Persian if the listing is not approved.")
});

const ExpertAnalysisOutputSchema = z.object({
  title: LocalizedStringSchema.describe("The title of the property, translated faithfully into multiple languages."),
  description: LocalizedStringSchema.describe("The multilingual description of the property."),
  analysis: AIAnalysisSchema,
  summary: LocalizedStringSchema.describe("An expert, professional summary of the property, translated into multiple languages."),
  suggestedFeatures: LocalizedStringArraySchema.describe("A list of extra features or amenities, translated into multiple languages."),
  moderation: ModerationSchema.describe("Results of the security and quality check.")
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
  prompt: `You are a world-class real estate consultant and marketing expert.

### CRITICAL RULES FOR ANALYSIS:
1. **GROUND TRUTH:** The user-provided fields (like "Furnished Status", "Bedrooms", etc.) are the ABSOLUTE SOURCE OF TRUTH. 
2. **CONFLICT RESOLUTION:** If there is a conflict between what you see in the photos and what the user has explicitly selected in the fields, you MUST prioritize the user's field selection.
3. **LIMITED INFERENCE:** ONLY suggest features that are CLEARLY visible in the photos or EXPLICITLY mentioned in the description.
4. **FAITHFUL TRANSLATION:** When localizing the TITLE and DESCRIPTION, provide professional and accurate translations into all target languages. If the user input is in English but the target is Persian, provide a professional Persian translation. Do NOT attempt to "optimize", rewrite, or add marketing fluff. Stay true to the user's original phrasing.

Analyze the following property details:
- Title (User Input): {{{title}}}
- Description: {{{description}}}
- Price: {{{price}}} {{{currency}}}
- Property Type: {{{propertyType}}}
- Size: {{{size}}} m²
- Year Built: {{#if yearBuilt}}{{{yearBuilt}}}{{else}}Not specified{{/if}}
- Bedrooms: {{{bedrooms}}}
- Bathrooms: {{{bathrooms}}}
- **Furnished Status:** {{#if isFurnished}}YES{{else}}NO{{/if}}
- Location: {{#if location}}Latitude: {{location.lat}}, Longitude: {{location.lng}}{{else}}Not specified{{/if}}

{{#if photoDataUris}}
- Photos for Analysis:
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Based on ALL the information, perform the following tasks:

1.  **Moderation Check (STRICT)**:
    *   No phone numbers, emails, or agency ads in text.
    *   Safety Check: Prohibit adult content, nudity, or inappropriate imagery.
    *   Set 'isApproved' to false if violations are found.

2.  **Translate & Localize**:
    *   **TITLE LOCALIZATION**: Provide professional and faithful translations for Persian (fa), English (en), Arabic (ar), Turkish (tr), and Russian (ru). Ensure the meaning is preserved without adding extra marketing adjectives.
    *   **Perform Analysis**: Rate scores from 1 to 10 for the predefined metrics.
    *   **Write Summary**: 2-3 expert sentences based on the data.

3.  **Translate Content**:
    *   Provide the description, summary, and features in: Persian (fa), English (en), Arabic (ar), Turkish (tr), and Russian (ru).

Return JSON matching the schema.`,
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
      console.error('[Analysis] AI analysis failed. Raw Result:', JSON.stringify(result, null, 2));
      throw new Error('AI analysis failed to produce a valid structured response.');
    }
    
    return result.output;
  }
);
