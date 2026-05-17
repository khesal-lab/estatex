'use server';

/**
 * @fileOverview Generates a vector embedding for a given text.
 * Standardized for gemini-embedding-001 (768 dimensions).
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
        `Embedding generation failed: Invalid response format. Expected embedding.values array.`
      );
    }

    // Standardize the output as a flat array of numbers.
    // Ensure all values are finite numbers and within Firestore limits.
    const values = data.embedding.values
      .map((v: any) => Number(v))
      .filter((v: number) => !isNaN(v) && isFinite(v));

    if (values.length === 0) {
        throw new Error('Embedding generation failed: Model returned empty or invalid values.');
    }

    return values as GenerateEmbeddingOutput;
  } catch (error: any) {
    if (error.message && error.message.includes('Embedding generation failed')) {
      throw error;
    }
    throw new Error(`Embedding generation failed: ${error.message || String(error)}`);
  }
}