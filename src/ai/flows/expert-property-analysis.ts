'use server';

/**
 * @fileOverview An AI expert that analyzes property details to provide scores and a summary.
 *
 * - expertPropertyAnalysis - A function that performs the expert analysis.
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

const ExpertAnalysisOutputSchema = z.object({
  title: LocalizedStringSchema.describe("The multilingual title of the property."),
  description: LocalizedStringSchema.describe("The multilingual description of the property."),
  analysis: AIAnalysisSchema,
  summary: LocalizedStringSchema.describe("An expert, professional summary of the property, translated into multiple languages."),
  suggestedFeatures: LocalizedStringArraySchema.describe("A list of extra features or amenities, translated into multiple languages.")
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
  prompt: `You are a world-class real estate consultant and an expert multilingual translator.

First, analyze the following property details. **You must first identify the language** of the provided title and description.
- Title: {{{title}}}
- Description: {{{description}}}
- Price: {{{price}}} {{{currency}}}
- Property Type: {{{propertyType}}}
- Size: {{{size}}} m²
- Bedrooms: {{{bedrooms}}}
- Bathrooms: {{{bathrooms}}}
- Furnished: {{#if isFurnished}}Yes{{else}}No{{/if}}
- Location: {{#if location}}Latitude: {{location.lat}}, Longitude: {{location.lng}}{{else}}Not specified on map{{/if}}

{{#if photoDataUris}}
- Photos for Analysis:
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Based on ALL the information (especially the images, structured details, and geographical location), perform the following tasks IN THE LANGUAGE YOU IDENTIFIED:

1.  **Perform Analysis**:
    *   **Generate Analysis Scores**: Rate the property from 1 to 10 on the following criteria. Be realistic and consistent with the provided data, images, and its location if provided.
        *   studentSuitability: How suitable is it for students? (Consider price, proximity to typical university areas, size).
        *   familySuitability: How suitable is it for a family? (Consider size, bedrooms, amenities, neighborhood safety/quietness).
        *   investmentPotential: What is its potential as a real estate investment? (Consider location trends, price, property type).
        *   luxuryLevel: How luxurious is the property? (Analyze finishes, views, and materials from the images and the prestige of the area).
    *   **Write an Expert Summary**: Provide a concise, professional summary (2-3 sentences). Highlight the unique selling points.
    *   **Suggest Additional Features**: Analyze the image(s) and text to identify features. Only list features that are actually present.

2.  **Translate All Content**:
    *   Translate the title, description, summary, and features into: Persian (fa), English (en), Arabic (ar), Turkish (tr), and Russian (ru).

3.  **Format Output**:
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
