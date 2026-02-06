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
    const result = await ai.embed({
      model: 'googleai/text-embedding-004',
      content,
    });

    // Defensive check 1: Ensure the result object itself is not null or undefined.
    if (!result) {
      throw new Error('Embedding generation failed: AI service returned an empty or null response.');
    }

    // Defensive check 2: Ensure the 'embedding' property exists on the result.
    if (!result.embedding) {
      // Try to provide more context about what was received instead of an embedding.
      const responseInfo = typeof result === 'object' ? `Received an object with keys: ${Object.keys(result).join(', ')}` : 'The response was not an object.';
      throw new Error(`Embedding generation failed: The AI response did not contain an 'embedding' property. ${responseInfo}`);
    }

    return result.embedding;
  }
);
