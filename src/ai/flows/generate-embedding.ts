'use server';

import { ai } from '@/ai/genkit';

/**
 * Generates a vector embedding for the given text content.
 * This is a simplified and robust version to isolate the persistent error.
 *
 * @param input The text content to be embedded. Must be a non-empty string.
 * @returns A promise that resolves to an array of numbers representing the vector embedding.
 * @throws An error if the input is invalid, the API key is missing, or the service call fails.
 */
export async function generateEmbedding(input: string): Promise<number[]> {
  // 1. Explicitly check for the API key at the point of use.
  if (!process.env.GEMINI_API_KEY) {
    console.error('[generateEmbedding] Critical Error: GEMINI_API_KEY is not set.');
    throw new Error('AI Service is not configured. The API key is missing.');
  }

  // 2. Validate input.
  if (!input || typeof input !== 'string' || !input.trim()) {
    throw new Error('Invalid input for embedding. A non-empty string is required.');
  }

  try {
    // 3. Make the direct call to the AI service.
    const response = await ai.embed({
      model: 'googleai/text-embedding-004', // Explicitly specify the model
      content: input,
    });

    // 4. Validate the output robustly.
    if (!response?.embedding || response.embedding.length === 0) {
      // This indicates the service responded but the data is not in the expected format.
      console.error('[generateEmbedding] Invalid response from AI service:', response);
      throw new Error('The AI service returned an invalid or empty embedding.');
    }

    return response.embedding;
  } catch (error: any) {
    // 5. Catch any other error, including internal errors from the library.
    console.error(`[generateEmbedding] AI service call failed catastrophically. Error: ${error.message}`, error);
    // Create a more informative error message.
    throw new Error(`Embedding generation failed. The AI service did not respond correctly. Details: ${error.message}`);
  }
}
