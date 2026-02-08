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
    // This automatically uses the configured model (e.g., text-embedding-004)
    // and handles authentication.
    const { embedding } = await ai.embed({
        content: input,
    });
    
    // 3. Return the resulting vector
    return embedding;
  } catch (error: any) {
    // 4. Provide robust error logging for debugging
    console.error(`[Embedding] Genkit embedding failed:`, error);
    throw new Error(`Embedding generation failed: The AI service could not process the text. Please try again. (Details: ${error.message || 'Unknown Genkit Error'})`);
  }
}
