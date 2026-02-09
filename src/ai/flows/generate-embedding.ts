'use server';

/**
 * @fileOverview Generates a vector embedding for a given text.
 *
 * - generateEmbedding - A function that creates a vector embedding from a string.
 */

import { ai } from '@/ai/genkit';

export type GenerateEmbeddingInput = string;
export type GenerateEmbeddingOutput = number[];

/**
 * Generates a vector embedding for the given text content.
 *
 * @param input The text content to be embedded.
 * @returns A promise that resolves to an array of numbers representing the vector embedding.
 * @throws An error if the input is invalid or if the embedding generation service fails.
 */
export async function generateEmbedding(
  input: GenerateEmbeddingInput
): Promise<GenerateEmbeddingOutput> {
  const trimmedInput = input ? input.trim() : '';
  if (!trimmedInput) {
    throw new Error('Embedding generation failed: Cannot process empty or invalid input text.');
  }

  try {
    const response = await ai.embed({
      model: 'googleai/text-embedding-004',
      content: trimmedInput,
    });

    // Defensive check: Ensure the response and its embedding property exist.
    // This handles cases where the service fails and returns a null/undefined response.
    if (!response || !response.embedding || !Array.isArray(response.embedding) || response.embedding.length === 0) {
      console.error('[Embedding] AI service returned an invalid response. Raw response:', JSON.stringify(response, null, 2));
      throw new Error('The embedding generation service returned an empty or invalid response.');
    }

    return response.embedding;
  } catch (error: any) {
    console.error(`[Embedding] An error occurred during embedding generation: ${error.message}`, { rawError: error });
    
    // Re-throw a more user-friendly error to be caught by the form.
    throw new Error(`Embedding generation failed. The AI service did not respond correctly. Details: ${error.message || 'Unknown error'}`);
  }
}
