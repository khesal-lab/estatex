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

  let response;
  try {
    // 2. Use Genkit's unified embedder
    response = await ai.embed({
        content: input,
    });
    
    // FOR DEBUGGING: Log the raw response from the AI service
    console.log('[Embedding] Raw AI Response:', JSON.stringify(response, null, 2));

    // 3. Add defensive check for the response from the AI service.
    if (!response || !response.embedding) {
      // Throw an error with the raw response for debugging purposes
      throw new Error(`AI service returned an invalid or empty embedding response. Raw Response: ${JSON.stringify(response)}`);
    }
    
    // 4. Return the resulting vector
    return response.embedding;

  } catch (error: any) {
    // 5. Provide robust error logging for debugging, including the full error object
    // This will help us see exactly what the AI service is returning on failure.
    console.error(`[Embedding] Raw error object from AI service:`, JSON.stringify(error, null, 2));
    
    let detailedMessage = 'An unknown error occurred.';
    if (error) {
        detailedMessage = error.message || JSON.stringify(error);
    }
    
    throw new Error(`Embedding generation failed. The AI service did not respond correctly. Raw error: ${detailedMessage}`);
  }
}
