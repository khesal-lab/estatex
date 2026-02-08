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
 *
 * @param input The text content to be embedded.
 * @returns A promise that resolves to an array of numbers representing the vector embedding.
 * @throws An error if the input is invalid or if the embedding generation service fails.
 */
export async function generateEmbedding(
  input: GenerateEmbeddingInput
): Promise<GenerateEmbeddingOutput> {
  // 1. Validate Input
  if (!input || typeof input !== 'string' || input.trim().length === 0) {
    throw new Error(`Embedding generation failed: Invalid or empty input provided.`);
  }

  try {
    // 2. Use Genkit's unified embedder
    const response = await ai.embed({
        content: input,
    });
    
    // 3. Add defensive check for the response from the AI service.
    // This prevents "Cannot convert undefined or null to object" errors.
    if (!response || !response.embedding) {
      throw new Error(`AI service returned an invalid or empty embedding response. Response was: ${JSON.stringify(response)}`);
    }
    
    // 4. Return the resulting vector
    return response.embedding;

  } catch (error: any) {
    // 5. Provide robust error logging for debugging
    console.error(`[Embedding] Genkit embedding failed:`, error);
    const errorMessage = error.message || 'Unknown Genkit Error';
    throw new Error(`Embedding generation failed: The AI service could not process the text. Please try again. (Details: ${errorMessage})`);
  }
}
