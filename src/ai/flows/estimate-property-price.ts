'use server';

/**
 * @fileOverview AI flow to estimate property price based on details, geographic location, and similar database listings.
 *
 * - estimatePropertyPrice - A function that suggests a price range based on provided context.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SimilarPropertySchema = z.object({
  price: z.number(),
  rentPrice: z.number().optional(),
  deposit: z.number().optional(),
  size: z.number(),
  bedrooms: z.number(),
  title: z.string(),
});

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
  similarProperties: z.array(SimilarPropertySchema).optional().describe('Actual listings from the database to use as reference.'),
});
export type PriceEstimationInput = z.infer<typeof PriceEstimationInputSchema>;

const PriceEstimationOutputSchema = z.object({
  canEstimate: z.boolean().describe('Whether the AI has enough information to provide a confident estimate.'),
  suggestedMin: z.number().optional().describe('Minimum suggested price.'),
  suggestedMax: z.number().optional().describe('Maximum suggested price.'),
  reasoning: z.object({
    fa: z.string(),
    en: z.string(),
    ar: z.string(),
    tr: z.string(),
    ru: z.string(),
    de: z.string(),
    uk: z.string(),
  }).optional().describe('The reasoning behind this estimation in multiple languages.'),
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
      prompt: `You are a real estate valuation expert. Your task is to provide a realistic price range for a property.

### CRITICAL INSTRUCTION:
1. **PRIORITIZE CONTEXT:** Use the provided "Similar Properties" from our database as your primary source of truth for current market values in that specific area.
2. **FALLBACK:** If no similar properties are provided, use your general knowledge of global real estate markets, but be conservative.
3. **CONFIDENCE CHECK:** If the location is vague and no similar properties are provided, or if you cannot determine a realistic range, set "canEstimate" to false.

Property Details:
- Title: {{{title}}}
- Type: {{{propertyType}}}
- Transaction: {{{transactionType}}}
- Size: {{{size}}} m²
- Bedrooms: {{{bedrooms}}}
- Location: {{#if location}}Lat: {{location.lat}}, Lng: {{location.lng}}{{else}}Not specified{{/if}}

{{#if similarProperties}}
Reference Data (Similar Listings in Database):
{{#each similarProperties}}
- {{{title}}}: Price: {{price}}, Rent: {{rentPrice}}, Deposit: {{deposit}}, Size: {{size}}m², Beds: {{bedrooms}}
{{/each}}
{{/if}}

Tasks:
1. If you can provide an estimate, set "canEstimate" to true. Provide total price for 'sale' and monthly rent for 'rent'.
2. Provide a brief reasoning (2 sentences) explaining factors like neighborhood average or comparison to reference data.
3. Translate reasoning into Persian (fa), English (en), Arabic (ar), Turkish (tr), Russian (ru), German (de), and Ukrainian (uk).

Return JSON matching the schema.`,
    });

    const {output} = await prompt(input);
    return output!;
  }
);
