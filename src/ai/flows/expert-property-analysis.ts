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
  photoDataUris: z
    .array(z.string().describe('A photo of the property as a data URI.'))
    .optional(),
});
export type ExpertAnalysisInput = z.infer<typeof ExpertAnalysisInputSchema>;

const ExpertAnalysisOutputSchema = z.object({
  analysis: AIAnalysisSchema,
  summary: z.string().describe("An expert, professional summary of the property in Persian, highlighting its pros and cons."),
  suggestedFeatures: z.array(z.string()).describe("A list of extra features or amenities identified from the image and description.")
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
  prompt: `You are a world-class real estate consultant in Iran, with deep expertise in property valuation, market trends, and structural analysis. Your task is to provide a professional, data-driven analysis of a property based on the provided information. Be critical, balanced, and insightful.

Analyze the following property details:
- Title: {{{title}}}
- Description: {{{description}}}
- Price: {{{price}}} تومان
{{#if photoDataUris}}
- Photos:
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Based on ALL the information (including the image(s) and price), perform the following tasks in Persian:

1.  **Generate Analysis Scores**: Rate the property from 1 to 10 on the following criteria. Be realistic. A small, old apartment shouldn't get a 10 for luxury. A very expensive place might have low student suitability.
    *   **studentSuitability**: How suitable is it for students? (Consider price, location implied from description, size).
    *   **familySuitability**: How suitable is it for a family? (Consider size, safety, amenities).
    *   **investmentPotential**: What is its potential as a real estate investment? (Consider location, market trends, price).
    *   **luxuryLevel**: How luxurious is the property? (Consider finishes, amenities, design from the image and description).

2.  **Write an Expert Summary**: Provide a concise, professional summary (2-3 sentences). Mention key strengths and potential weaknesses. For example, "This unit offers excellent value for students due to its proximity to the university, but its small size makes it less ideal for families. The building appears older, which could imply higher maintenance costs."

3.  **Suggest Additional Features**: Analyze the image(s) and text to identify features. **Only list features that are explicitly mentioned in the description or are undeniably visible in the image.** Do not invent or assume features. Stick to factual observations. For example, if the description says 'کفپوش پارکت', list it. If the image clearly shows a balcony, list 'دارای بالکن'. Do not list things like 'مقاوم در برابر زلزله' (earthquake resistant) unless it is explicitly stated.

Return the result as a single JSON object matching the output schema.
`,
});

const expertPropertyAnalysisFlow = ai.defineFlow(
  {
    name: 'expertPropertyAnalysisFlow',
    inputSchema: ExpertAnalysisInputSchema,
    outputSchema: ExpertAnalysisOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
