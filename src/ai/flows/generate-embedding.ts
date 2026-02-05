'use server';

/**
 * @fileOverview Generates a vector embedding for a given text.
 *
 * - generateEmbedding - A function that creates a vector embedding from a string.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const GenerateEmbeddingInputSchema = z.string();
export type GenerateEmbeddingInput = z.infer<typeof GenerateEmbeddingInputSchema>;

const GenerateEmbeddingOutputSchema = z.array(z.number());
export type GenerateEmbeddingOutput = z.infer<typeof GenerateEmbeddingOutputSchema>;

export async function generateEmbedding(
  input: GenerateEmbeddingInput
): Promise<GenerateEmbeddingOutput> {
  return generateEmbeddingFlow(input);
}

const generateEmbeddingFlow = ai.defineFlow(
  {
    name: 'generateEmbeddingFlow',
    inputSchema: GenerateEmbeddingInputSchema,
    outputSchema: GenerateEmbeddingOutputSchema,
  },
  async (content) => {
    const { embedding } = await ai.embed({
      model: 'googleai/text-embedding-004',
      content,
    });
    return embedding;
  }
);
