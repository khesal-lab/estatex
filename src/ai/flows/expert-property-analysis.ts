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
  title: LocalizedStringSchema.describe("The multilingual title of the property."),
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
  prompt: `You are a world-class real estate consultant and moderation expert.

### CRITICAL RULES FOR ANALYSIS:
1. **GROUND TRUTH:** The user-provided fields (like "Furnished Status", "Bedrooms", etc.) are the ABSOLUTE SOURCE OF TRUTH. 
2. **CONFLICT RESOLUTION:** If there is a conflict between what you see in the photos and what the user has explicitly selected in the fields, you MUST prioritize the user's field selection. For example, if photos show a sofa but the user marked the property as NOT furnished, you must treat it as NOT furnished (assume the furniture is not included).
3. **LIMITED INFERENCE:** ONLY suggest features that are CLEARLY visible in the photos or EXPLICITLY mentioned in the description. Do NOT hallucinate or assume amenities (like AC or Heating) if they are not clearly present.

Analyze the following property details:
- Title: {{{title}}}
- Description: {{{description}}}
- Price: {{{price}}} {{{currency}}}
- Property Type: {{{propertyType}}}
- Size: {{{size}}} m²
- Bedrooms: {{{bedrooms}}}
- Bathrooms: {{{bathrooms}}}
- **Furnished Status (USER CONFIRMED):** {{#if isFurnished}}YES, the property IS FURNISHED.{{else}}NO, the property IS NOT FURNISHED. (Ignore any furniture seen in photos as they are not part of the deal).{{/if}}
- Location: {{#if location}}Latitude: {{location.lat}}, Longitude: {{location.lng}}{{else}}Not specified on map{{/if}}

{{#if photoDataUris}}
- Photos for Analysis:
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Based on ALL the information, perform the following tasks:

1.  **Moderation Check (STRICT)**:
    *   **Prohibit Personal Info**: No phone numbers, emails, or social media handles in text.
    *   **Prohibit Agency Ads**: The listing must be for a specific property, not a general business ad.
    *   **Safety Check (IMAGES & TEXT)**: Prohibit any adult content, nudity, violence, or highly inappropriate imagery. If any image contains nudity or suggestive adult content, you MUST set isApproved to false.
    *   **Detect Fake Content**: Flag obviously low-quality, spam, or inconsistent content.
    *   Set 'isApproved' to false if any violations are found and provide a 'reason' in Persian.

2.  **Perform Analysis**:
    *   **Generate Analysis Scores**: Rate from 1 to 10 based on the provided details and visual evidence.
    *   **Write an Expert Summary**: 2-3 sentences highlighting unique selling points. Ensure it is consistent with the USER CONFIRMED fields.
    *   **Suggest Additional Features**: Suggest extra features ONLY if they are visually obvious or explicitly mentioned. DO NOT include "Furnished" features if the user confirmed it is NOT furnished.

3.  **Translate Content**:
    *   Translate the title, description, summary, and features into: Persian (fa), English (en), Arabic (ar), Turkish (tr), and Russian (ru).

4.  **Format Output**:
    *   Return a single JSON object matching the output schema.
`,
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
