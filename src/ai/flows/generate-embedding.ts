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
  // 1. Stricter Input Validation
  if (!input || typeof input !== 'string' || input.trim().length === 0) {
    throw new Error('Embedding generation failed: Invalid or empty input provided.');
  }

  let response;
  try {
    // 2. Use Genkit's unified embedder
    response = await ai.embed({
      content: input,
    });

    // 3. Defensive Check for the response from the AI service.
    // This is crucial because the service might return a successful status code
    // but an empty or malformed payload.
    if (!response || !response.embedding || !Array.isArray(response.embedding) || response.embedding.length === 0) {
      console.error('[Embedding] AI service returned an invalid or empty embedding response. Raw Response:', JSON.stringify(response, null, 2));
      throw new Error(`AI service returned an invalid or empty embedding response. Raw Response: ${JSON.stringify(response)}`);
    }
    
    // 4. Return the resulting vector if everything is valid
    return response.embedding;

  } catch (error: any) {
    // 5. Provide robust error logging for debugging.
    // This will help us see exactly what the AI service or Genkit library is returning on failure.
    console.error('[Embedding] Raw error object from AI service/Genkit:', JSON.stringify(error, null, 2));
    
    let detailedMessage = 'An unknown error occurred.';
    if (error) {
        // We construct a detailed message, prioritizing the error's own message property.
        detailedMessage = error.message || JSON.stringify(error);
    }
    
    // Throw a new, more informative error that will be displayed to the user.
    throw new Error(`Embedding generation failed. The AI service did not respond correctly. Raw error: ${detailedMessage}`);
  }
}
