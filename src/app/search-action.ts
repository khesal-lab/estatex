'use server';

import { z } from 'zod';

export interface SearchState {
  query: string | null;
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
      message: validatedFields.error.issues[0].message,
    };
  }
  
  const queryText = validatedFields.data.query;

  // Simple text search: just return the validated query.
  // The actual filtering will happen on the client.
  if (!queryText) {
    return { query: null, message: null };
  }

  return {
    query: queryText,
    message: null,
  };
}
