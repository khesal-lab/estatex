'use server';

import { z } from 'zod';

export interface SearchState {
  query: string | null;
  message: string | null;
}

const SearchSchema = z.object({
  query: z.string(),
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
      message: validatedFields.error.issues[0].message,
    };
  }

  // Bypassing AI embedding, just returning the query string for simple text search.
  return {
    query: validatedFields.data.query,
    message: null,
  };
}
