'use server';

import { generateEmbedding } from '@/ai/flows/generate-embedding';
import { z } from 'zod';

export interface SearchState {
  queryEmbedding: number[] | null;
  message: string | null;
}

const SearchSchema = z.object({
  query: z.string().min(1, { message: 'Search query cannot be empty.' }),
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
      queryEmbedding: null,
      message: validatedFields.error.issues[0].message,
    };
  }

  try {
    const embedding = await generateEmbedding(validatedFields.data.query);
    return {
      queryEmbedding: embedding,
      message: null,
    };
  } catch (error) {
    console.error('Error generating embedding for search:', error);
    // In a real app, you might want a more user-friendly error message
    return {
      queryEmbedding: null,
      message: 'Failed to connect to the AI service for search. Please try again later.',
    };
  }
}
