'use server';

import { z } from 'zod';
import { generateEmbedding } from '@/ai/flows/generate-embedding';


export interface SearchState {
  query: string | null;
  embedding: number[] | null;
  message: string | null;
}

const SearchSchema = z.object({
  query: z.string().optional(),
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
      embedding: null,
      message: validatedFields.error.issues[0].message,
    };
  }
  
  const queryText = validatedFields.data.query;

  if (!queryText) {
    return { query: null, embedding: null, message: null };
  }

  try {
    const embedding = await generateEmbedding(queryText);
    return {
      query: queryText,
      embedding: embedding,
      message: null,
    };
  } catch (error: any) {
    console.error("Search Action - Embedding Error:", error);
    return {
      query: queryText,
      embedding: null,
      message: error.message || "Failed to generate embedding for search.",
    };
  }
}
