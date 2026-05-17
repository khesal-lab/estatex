'use server';

/**
 * @fileOverview Generates a vector embedding for a given text.
 * Optimized for Firestore compatibility with consistent 768 dimensions.
 * Includes fallback mechanism if the latest model is unavailable.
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
  
  // Padding with zeros if smaller (unlikely for Gemini models but safe)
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
    // PRIMARY ATTEMPT: Use text-embedding-004 (Latest, supports explicit dimensionality)
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text: trimmedContent }] },
          outputDimensionality: 768,
        }),
      }
    );

    if (response.ok) {
      const data = await response.json();
      return parseResponse(data);
    }

    // FALLBACK ATTEMPT: If 404 (Not Found) or 400 (Unsupported), try the older but widely available 001 model
    if (response.status === 404 || response.status === 400) {
      console.warn(`Model text-embedding-004 failed with status ${response.status}. Falling back to text-embedding-001.`);
      
      const fallbackResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-001:embedContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'models/text-embedding-001',
            content: { parts: [{ text: trimmedContent }] },
          }),
        }
      );

      if (!fallbackResponse.ok) {
        const errorData = await fallbackResponse.text();
        throw new Error(`Fallback API failed (${fallbackResponse.status}): ${errorData}`);
      }

      const fallbackData = await fallbackResponse.json();
      return parseResponse(fallbackData);
    }

    const errorData = await response.text();
    throw new Error(`API responded with status ${response.status}: ${errorData}`);

  } catch (error: any) {
    if (error.message && error.message.includes('Embedding generation failed')) {
      throw error;
    }
    throw new Error(`Embedding generation failed: ${error.message || String(error)}`);
  }
}
