'use server';

/**
 * @fileOverview AI flow to estimate property price based on details and geographic location.
 *
 * - estimatePropertyPrice - A function that suggests a price range.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const PriceEstimationInputSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  propertyType: z.string(),
  transactionType: z.enum(['sale', 'rent']),
  size: z.number(),
  bedrooms: z.number(),
  location: z.object({
    lat: z.number(),
    lng: z.number(),
  }).optional(),
  photoDataUris: z.array(z.string()).optional(),
});
export type PriceEstimationInput = z.infer<typeof PriceEstimationInputSchema>;

const PriceEstimationOutputSchema = z.object({
  suggestedMin: z.number().describe('Minimum suggested price.'),
  suggestedMax: z.number().describe('Maximum suggested price.'),
  reasoning: z.object({
    fa: z.string(),
    en: z.string(),
    ar: z.string(),
    tr: z.string(),
    ru: z.string(),
  }).describe('The reasoning behind this estimation in multiple languages.'),
});
export type PriceEstimationOutput = z.infer<typeof PriceEstimationOutputSchema>;

export async function estimatePropertyPrice(
  input: PriceEstimationInput
): Promise<PriceEstimationOutput> {
  return estimatePropertyPriceFlow(input);
}

const estimatePropertyPriceFlow = ai.defineFlow(
  {
    name: 'estimatePropertyPriceFlow',
    inputSchema: PriceEstimationInputSchema,
    outputSchema: PriceEstimationOutputSchema,
  },
  async input => {
    const prompt = ai.definePrompt({
      name: 'estimatePropertyPricePrompt',
      input: {schema: PriceEstimationInputSchema},
      output: {schema: PriceEstimationOutputSchema},
      prompt: `You are a real estate valuation expert. Estimate a realistic price range for the following property based on its characteristics and location.

Property Details:
- Title: {{{title}}}
- Type: {{{propertyType}}}
- Transaction: {{{transactionType}}}
- Size: {{{size}}} m²
- Bedrooms: {{{bedrooms}}}
- Location: {{#if location}}Lat: {{location.lat}}, Lng: {{location.lng}}{{else}}Not specified{{/if}}
- Description: {{{description}}}

{{#if photoDataUris}}
- Visual Context: (Photos provided for quality assessment)
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Tasks:
1. Use your knowledge of global real estate markets (especially in the region specified by coordinates) to provide a realistic price range.
2. If it's a 'sale', provide total price. If it's 'rent', provide monthly rent.
3. Provide a brief reasoning (2 sentences) explaining factors like neighborhood average, property size, or luxury features.
4. Translate the reasoning into Persian (fa), English (en), Arabic (ar), Turkish (tr), and Russian (ru).

Return the result as JSON.`,
    });

    const {output} = await prompt(input);
    return output!;
  }
);
