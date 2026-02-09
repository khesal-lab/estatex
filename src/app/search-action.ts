'use server';

import { z } from 'zod';
import { generateEmbedding } from '@/ai/flows/generate-embedding';

export interface SearchState {
  query: string | null;
  vector: number[] | null;
  message: string | null;
}

const SearchSchema = z.object({
  query: z.string().min(1, 'Search query cannot be empty.'),
});

export async function searchAction(
  prevState: SearchState,
  formData: FormData
): Promise<SearchState> {
  
  const validatedFields = SearchSchema.safeParse({
    query: formData.get('query'),
  });

  if (!validatedFields.success) {
    return {
      query: null,
      vector: null,
      message: validatedFields.error.issues[0].message,
    };
  }
  
  const queryText = validatedFields.data.query;

  try {
    const queryVector = await generateEmbedding(queryText);
    return {
      query: queryText,
      vector: queryVector,
      message: null,
    };
  } catch (error: any) {
    console.error("Embedding generation failed in search action:", error);
    return {
      query: queryText,
      vector: null,
      message: error.message || "Failed to generate search vector.",
    }
  }
}
