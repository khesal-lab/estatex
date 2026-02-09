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

/**
 * Generates a vector embedding for the given text content using the Genkit AI framework.
 * This function is designed to be robust against various failure modes.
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
    throw new Error('Embedding generation failed: Invalid or empty input provided.');
  }

  try {
    // Explicitly specify the model to prevent resolution issues.
    const response = await ai.embed({
      model: 'googleai/text-embedding-004',
      content: trimmedInput,
    });

    // Defensive check: Ensure the service returned a valid, non-empty embedding array.
    if (!response?.embedding?.length) {
      console.error('[Embedding] AI service returned an invalid or empty embedding response. Raw Response:', JSON.stringify(response, null, 2));
      throw new Error('AI service returned an invalid or empty embedding.');
    }
    
    return response.embedding;

  } catch (error: any) {
    // Catch any error during the `ai.embed` call, which could be a network issue or an internal library error.
    console.error('[Embedding] Raw error object from AI service/Genkit:', error);
    
    const detailedMessage = error.message || String(error);
    throw new Error(`Embedding generation failed. The AI service did not respond correctly. Details: ${detailedMessage}`);
  }
}
