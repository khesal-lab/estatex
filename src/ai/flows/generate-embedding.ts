'use server';

/**
 * @fileOverview Generates a vector embedding for a given text.
 *
 * - generateEmbedding - A function that creates a vector embedding from a string.
 */

import { z } from 'zod';

const GenerateEmbeddingInputSchema = z.string();
export type GenerateEmbeddingInput = z.infer<typeof GenerateEmbeddingInputSchema>;

const GenerateEmbeddingOutputSchema = z.array(z.number());
export type GenerateEmbeddingOutput = z.infer<typeof GenerateEmbeddingOutputSchema>;

export async function generateEmbedding(
  input: GenerateEmbeddingInput
): Promise<GenerateEmbeddingOutput> {
  if (!input || typeof input !== 'string') {
    throw new Error(`Embedding generation failed: Invalid input. Expected string, got ${typeof input}`);
  }

  const trimmedContent = input.trim();
  if (trimmedContent.length === 0) {
    throw new Error('Embedding generation failed: Content is empty');
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Embedding generation failed: GEMINI_API_KEY environment variable is not set');
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'models/gemini-embedding-001',
          content: {
            parts: [
              {
                text: trimmedContent,
              },
            ],
          },
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`API responded with status ${response.status}: ${errorData}`);
    }

    const data = await response.json();

    if (!data.embedding || !Array.isArray(data.embedding.values)) {
      throw new Error(
        `Embedding generation failed: Invalid response format. Expected embedding.values array, got: ${JSON.stringify(data)}`
      );
    }

    // Ensure we return a flat array of numbers (exactly 768 dimensions for this model)
    const values = data.embedding.values.map((v: any) => Number(v));
    return values as GenerateEmbeddingOutput;
  } catch (error: any) {
    if (error.message && error.message.includes('Embedding generation failed')) {
      throw error;
    }
    throw new Error(`Embedding generation failed: ${error.message || String(error)}`);
  }
}
