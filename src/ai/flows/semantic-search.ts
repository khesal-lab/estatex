'use server';

/**
 * @fileOverview Performs semantic search on properties.
 *
 * - semanticSearch - A function that finds properties semantically similar to a query.
 * - SemanticSearchInput - The input type for the semanticSearch function.
 * - SemanticSearchOutput - The return type for the semanticSearchOutput function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const PropertySchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string().optional(),
});

const SemanticSearchInputSchema = z.object({
  query: z.string().describe("The user's search query for a property."),
  properties: z.array(PropertySchema).describe('The list of properties to search through.'),
});
export type SemanticSearchInput = z.infer<typeof SemanticSearchInputSchema>;

const SemanticSearchOutputSchema = z.object({
  sortedIds: z
    .array(z.string())
    .describe('An array of property IDs, sorted by semantic relevance to the query.'),
});
export type SemanticSearchOutput = z.infer<typeof SemanticSearchOutputSchema>;

export async function semanticSearch(
  input: SemanticSearchInput
): Promise<SemanticSearchOutput> {
  return semanticSearchFlow(input);
}

const prompt = ai.definePrompt({
  name: 'semanticSearchPrompt',
  input: {schema: SemanticSearchInputSchema},
  output: {schema: SemanticSearchOutputSchema},
  prompt: `You are an intelligent real estate search engine in Iran. Your task is to rank properties based on their semantic relevance to a user's query in Persian.
Analyze the user's Persian query and the list of available properties. Return an array of property IDs, sorted from the most relevant to the least relevant.

User Query: "{{query}}"

Available Properties:
---
{{#each properties}}
ID: {{this.id}}, Title: {{this.title}}, Description: {{this.description}}
{{/each}}
---

Based on the query and properties, return only a JSON object with a 'sortedIds' key containing an array of the property IDs, sorted by relevance. Do not include any other text in your response.
`,
});

const semanticSearchFlow = ai.defineFlow(
  {
    name: 'semanticSearchFlow',
    inputSchema: SemanticSearchInputSchema,
    outputSchema: SemanticSearchOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
