'use server';

/**
 * @fileOverview Generates a vector embedding for a given text.
 * Optimized for Firestore compatibility with consistent 768 dimensions.
 * Uses the latest stable gemini-embedding-001 model and v1 endpoint.
 */

import { z } from 'zod';

const GenerateEmbeddingInputSchema = z.string();
export type GenerateEmbeddingInput = z.infer<typeof GenerateEmbeddingInputSchema>;

const GenerateEmbeddingOutputSchema = z.array(z.number());
export type GenerateEmbeddingOutput = z.infer<typeof GenerateEmbeddingOutputSchema>;

/**
 * Standardizes the embedding array to exactly 768 dimensions.
 * Required for consistent vector math in semantic search.
 */
function standardizeDimensions(values: number[]): number[] {
  const TARGET_DIM = 768;
  if (values.length === TARGET_DIM) return values;
  
  if (values.length > TARGET_DIM) {
    return values.slice(0, TARGET_DIM);
  }
  
  // Padding with zeros if smaller
  const padded = [...values];
  while (padded.length < TARGET_DIM) {
    padded.push(0);
  }
  return padded;
}

function parseResponse(data: any): number[] {
  if (!data.embedding || !Array.isArray(data.embedding.values)) {
    throw new Error('Invalid response format from Gemini API.');
  }

  const values = data.embedding.values
    .map((v: any) => Number(v))
    .filter((v: number) => !isNaN(v) && isFinite(v));

  if (values.length === 0) {
    throw new Error('Model returned empty or invalid values.');
  }

  return standardizeDimensions(values);
}

export async function generateEmbedding(
  input: GenerateEmbeddingInput
): Promise<GenerateEmbeddingOutput> {
  if (!input || typeof input !== 'string') {
    throw new Error(`Embedding generation failed: Invalid input.`);
  }

  const trimmedContent = input.trim();
  if (trimmedContent.length === 0) {
    throw new Error('Embedding generation failed: Content is empty');
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Embedding generation failed: GEMINI_API_KEY is not set');
  }

  try {
    // Using the stable v1 API and gemini-embedding-001 as requested
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1/models/gemini-embedding-001:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/gemini-embedding-001',
          content: { parts: [{ text: trimmedContent }] },
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.text();
      throw new Error(`API responded with status ${response.status}: ${errorData}`);
    }

    const data = await response.json();
    return parseResponse(data);

  } catch (error: any) {
    if (error.message && error.message.includes('Embedding generation failed')) {
      throw error;
    }
    throw new Error(`Embedding generation failed: ${error.message || String(error)}`);
  }
}
