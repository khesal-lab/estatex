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


const LocalizedStringSchema = z.object({
    fa: z.string(),
    en: z.string(),
    ar: z.string(),
    tr: z.string(),
    ru: z.string(),
});

const LocalizedStringArraySchema = z.object({
    fa: z.array(z.string()),
    en: z.array(z.string()),
    ar: z.array(z.string()),
    tr: z.array(z.string()),
    ru: z.array(z.string()),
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
  prompt: `You are a world-class real estate consultant and an expert translator. Your task is to provide a professional, data-driven analysis of a property and then translate the key information into multiple languages.

First, analyze the following property details provided in Persian:
- Title: {{{title}}}
- Description: {{{description}}}
- Price: {{{price}}} تومان
{{#if photoDataUris}}
- Photos:
{{#each photoDataUris}}
{{media url=this}}
{{/each}}
{{/if}}

Based on ALL the information (including the image(s) and price), perform the following tasks:

1.  **Perform Analysis in Persian**:
    *   **Generate Analysis Scores**: Rate the property from 1 to 10 on the following criteria. Be realistic. A small, old apartment shouldn't get a 10 for luxury. A very expensive place might have low student suitability.
        *   **studentSuitability**: How suitable is it for students? (Consider price, location implied from description, size).
        *   **familySuitability**: How suitable is it for a family? (Consider size, safety, amenities).
        *   **investmentPotential**: What is its potential as a real estate investment? (Consider location, market trends, price).
        *   **luxuryLevel**: How luxurious is the property? (Consider finishes, amenities, design from the image and description).
    *   **Write an Expert Summary (in Persian)**: Provide a concise, professional summary (2-3 sentences). Mention key strengths and potential weaknesses. For example, "This unit offers excellent value for students due to its proximity to the university, but its small size makes it less ideal for families. The building appears older, which could imply higher maintenance costs."
    *   **Suggest Additional Features (in Persian)**: Analyze the image(s) and text to identify features. **Only list features that are explicitly mentioned in the description or are undeniably visible in the image.** Do not invent or assume features. Stick to factual observations.

2.  **Translate All Content**:
    *   Take the original Persian **title**, the original Persian **description**, your generated Persian **summary**, and your suggested Persian **features**.
    *   Translate all of them from Persian to the following four languages: English (en), Arabic (ar), Turkish (tr), and Russian (ru).

3.  **Format Output**:
    *   Return a single JSON object matching the output schema.
    *   The \`title\`, \`description\`, \`summary\`, and \`features\` fields must be objects with keys \`fa\`, \`en\`, \`ar\`, \`tr\`, and \`ru\`.
    *   The original Persian content for each field must be placed under the \`fa\` key.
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
