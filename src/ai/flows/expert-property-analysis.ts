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
{{#if photoDataUris}}
- Photos:
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Based on ALL the information (including the image(s) and price), perform the following tasks IN THE LANGUAGE YOU IDENTIFIED:

1.  **Perform Analysis**:
    *   **Generate Analysis Scores**: Rate the property from 1 to 10 on the following criteria. Be realistic. A small, old apartment shouldn't get a 10 for luxury. A very expensive place might have low student suitability.
        *   studentSuitability**: How suitable is it for students? (Consider price, location implied from description, size).
        *   familySuitability**: How suitable is it for a family? (Consider size, safety, amenities).
        *   investmentPotential**: What is its potential as a real estate investment? (Consider location, market trends, price).
        *   luxuryLevel**: How luxurious is the property? (Consider finishes, amenities, design from the image and description).
    *   **Write an Expert Summary**: Provide a concise, professional summary (2-3 sentences). Mention key strengths and potential weaknesses. For example, "This unit offers excellent value for students due to its proximity to the university, but its small size makes it less ideal for families. The building appears older, which could imply higher maintenance costs."
    *   **Suggest Additional Features**: Analyze the image(s) and text to identify features. **Only list features that are explicitly mentioned in the description or are undeniably visible in the image.** Do not invent or assume features. Stick to factual observations.

2.  **Translate All Content**:
    *   Take the original **title** and **description** that you were given.
    *   Take your generated **summary** and your suggested **features**.
    *   Translate all four of these from the original language into the following five languages: Persian (fa), English (en), Arabic (ar), Turkish (tr), and Russian (ru). If the original language is one of these, you can just copy it for that key.

3.  **Format Output**:
    *   Return a single JSON object matching the output schema.
    *   The \`title\`, \`description\`, \`summary\`, and \`features\` fields must be objects with keys \`fa\`, \`en\`, \`ar\`, \`tr\`, and \`ru\`.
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

    // Defensive check: Ensure the result and its output property exist.
    // This can happen if the model's response doesn't conform to the Zod schema, or if the service fails.
    if (!result || !result.output) {
      console.error('[Analysis] AI analysis failed to produce a valid structured response. Raw Result:', JSON.stringify(result, null, 2));
      throw new Error('AI analysis failed to produce a valid structured response. The model may have returned an unparsable format or timed out.');
    }
    
    return result.output;
  }
);
