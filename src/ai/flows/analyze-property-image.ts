'use server';

/**
 * @fileOverview Analyzes a property image and suggests relevant features and amenities.
 *
 * - analyzePropertyImage - A function that handles the property image analysis process.
 * - AnalyzePropertyImageInput - The input type for the analyzePropertyImage function.
 * - AnalyzePropertyImageOutput - The return type for the analyzePropertyImage function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AnalyzePropertyImageInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo of a property, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type AnalyzePropertyImageInput = z.infer<typeof AnalyzePropertyImageInputSchema>;

const AnalyzePropertyImageOutputSchema = z.object({
  suggestedFeatures: z
    .array(z.string())
    .describe('An array of suggested features and amenities for the property.'),
});
export type AnalyzePropertyImageOutput = z.infer<typeof AnalyzePropertyImageOutputSchema>;

export async function analyzePropertyImage(
  input: AnalyzePropertyImageInput
): Promise<AnalyzePropertyImageOutput> {
  return analyzePropertyImageFlow(input);
}

const prompt = ai.definePrompt({
  name: 'analyzePropertyImagePrompt',
  input: {schema: AnalyzePropertyImageInputSchema},
  output: {schema: AnalyzePropertyImageOutputSchema},
  prompt: `You are an expert real estate agent specializing in writing compelling property listings.

  Based on the following image of a property, suggest relevant features and amenities to highlight in the listing.
  Return the suggestions as a list of strings.

  Image: {{media url=photoDataUri}}
  `,
});

const analyzePropertyImageFlow = ai.defineFlow(
  {
    name: 'analyzePropertyImageFlow',
    inputSchema: AnalyzePropertyImageInputSchema,
    outputSchema: AnalyzePropertyImageOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
