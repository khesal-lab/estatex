'use server';

/**
 * @fileOverview Generates a vector embedding for a given text using a Genkit flow.
 *
 * - generateEmbedding - A function that creates a vector embedding from a string.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

// Define the schema for the flow's input and output.
const GenerateEmbeddingInputSchema = z.string();
export type GenerateEmbeddingInput = z.infer<typeof GenerateEmbeddingInputSchema>;

const GenerateEmbeddingOutputSchema = z.array(z.number());
export type GenerateEmbeddingOutput = z.infer<typeof GenerateEmbeddingOutputSchema>;

/**
 * Defines a Genkit flow to encapsulate the embedding generation logic.
 * This aligns with other AI interactions in the app and can be more robust.
 */
const embeddingFlow = ai.defineFlow(
  {
    name: 'embeddingFlow',
    inputSchema: GenerateEmbeddingInputSchema,
    outputSchema: GenerateEmbeddingOutputSchema,
  },
  async (content) => {
    // Within the flow, call the embedding model.
    const { embedding } = await ai.embed({
      model: 'googleai/text-embedding-004', // Explicitly use the correct model
      content,
    });

    // The response from `ai.embed` might not contain an embedding if the API call fails.
    if (!embedding || embedding.length === 0) {
      throw new Error('The embedding generation service returned an empty or invalid response.');
    }

    return embedding;
  }
);


/**
 * Generates a vector embedding for the given text content by invoking the embeddingFlow.
 * This function acts as a robust wrapper around the Genkit flow.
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
    // Execute the defined flow with the provided input.
    const result = await embeddingFlow(trimmedInput);
    return result;
  } catch (error: any) {
    // This will catch errors from the flow's execution, including network issues or API failures.
    console.error(`[Embedding Flow] An error occurred: ${error.message}`, { rawError: error });
    
    // Re-throw a more user-friendly error to be caught by the form.
    throw new Error(`Embedding generation failed. The AI service did not respond correctly. Details: ${error.message || 'Unknown error'}`);
  }
}
