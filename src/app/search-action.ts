'use server';

import { z } from 'zod';
import { generateEmbedding } from '@/ai/flows/generate-embedding';
import { voiceSearch } from '@/ai/flows/voice-search-flow';


export interface SearchState {
  query: string | null;
  embedding: number[] | null;
  message: string | null;
}

const SearchSchema = z.object({
  query: z.string().optional(),
  audioDataUri: z.string().optional(),
});

export async function searchAction(
  prevState: SearchState,
  formData: FormData
): Promise<SearchState> {
  
  const validatedFields = SearchSchema.safeParse({
    query: formData.get('query'),
    audioDataUri: formData.get('audioDataUri'),
  });

  if (!validatedFields.success) {
    return {
      query: null,
      embedding: null,
      message: validatedFields.error.issues[0].message,
    };
  }
  
  const { query: queryText, audioDataUri } = validatedFields.data;

  try {
    // If audio is provided, prioritize it for voice search
    if (audioDataUri && audioDataUri.startsWith('data:audio')) {
      const result = await voiceSearch({ audioDataUri });
      return {
        query: result.query,
        embedding: result.embedding,
        message: null,
      };
    }

    // Fallback to text search
    if (!queryText) {
      return { query: null, embedding: null, message: null };
    }

    const embedding = await generateEmbedding(queryText);
    return {
      query: queryText,
      embedding: embedding,
      message: null,
    };
  } catch (error: any) {
    console.error("Search Action Error:", error);
    return {
      query: queryText || null,
      embedding: null,
      message: error.message || "Search failed.",
    };
  }
}
