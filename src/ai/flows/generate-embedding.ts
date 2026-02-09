'use server';

import { ai } from '@/ai/genkit';

export type GenerateEmbeddingInput = string;
export type GenerateEmbeddingOutput = number[];

/**
 * Generates a vector embedding for the given text content by calling the AI service.
 * This function relies on the caller for comprehensive validation and error handling.
 *
 * @param input The text content to be embedded.
 * @returns A promise that resolves to an array of numbers representing the vector embedding.
 * @throws An error if the AI service call fails.
 */
export async function generateEmbedding(
  input: GenerateEmbeddingInput
): Promise<GenerateEmbeddingOutput> {
  try {
    const response = await ai.embed({
      model: 'googleai/text-embedding-004',
      content: input,
    });
    // The response or its embedding property can be null/undefined if the service fails.
    return response?.embedding;
  } catch (error: any) {
    console.error(`[generateEmbedding] AI service call failed: ${error.message}`);
    // Re-throw the error to be caught by the calling action/function.
    throw new Error(`AI service call failed. Details: ${error.message}`);
  }
}
