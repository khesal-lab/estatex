'use server';

/**
 * @fileOverview An AI agent that geocodes a location from a property description.
 *
 * - geocodePropertyDescription - A function that extracts coordinates from a text description.
 * - GeocodeInput - The input type for the function.
 * - GeocodeOutput - The return type for the function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'zod';

const GeocodeInputSchema = z.object({
  description: z.string().describe('The property description, which may contain an address or location name in any language.'),
});
export type GeocodeInput = z.infer<typeof GeocodeInputSchema>;

const GeocodeOutputSchema = z.object({
  location: z.object({
    lat: z.number().describe('The latitude of the extracted location.'),
    lng: z.number().describe('The longitude of the extracted location.'),
  }).nullable().describe('The extracted coordinates, or null if no location could be determined.'),
});
export type GeocodeOutput = z.infer<typeof GeocodeOutputSchema>;

export async function geocodePropertyDescription(
  input: GeocodeInput
): Promise<GeocodeOutput> {
  return geocodePropertyDescriptionFlow(input);
}

const prompt = ai.definePrompt({
  name: 'geocodePropertyDescriptionPrompt',
  input: {schema: GeocodeInputSchema},
  output: {schema: GeocodeOutputSchema},
  prompt: `You are an expert geocoding assistant. Your task is to extract the geographical coordinates (latitude and longitude) from a property description. The description can be in any language.

Analyze the following description:
"{{{description}}}"

- Identify any mention of a street, neighborhood, city, country, or landmark.
- Based on the identified location, determine its most likely latitude and longitude.
- If a clear location can be determined, return the coordinates in the 'location' object.
- If no specific location is mentioned or the location is too vague, return null for the 'location' field.

Return the result as a single JSON object matching the output schema.
`,
});

const geocodePropertyDescriptionFlow = ai.defineFlow(
  {
    name: 'geocodePropertyDescriptionFlow',
    inputSchema: GeocodeInputSchema,
    outputSchema: GeocodeOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    if (!output) {
      // This can happen if the model fails to produce a parsable JSON response.
      // Gracefully fail by returning an object that indicates no location was found.
      return { location: null };
    }
    return output;
  }
);
