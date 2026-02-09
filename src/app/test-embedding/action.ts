'use server';

import { generateEmbedding } from '@/ai/flows/generate-embedding';

export interface TestState {
  result?: any;
  error?: string;
  submittedText?: string;
}

export async function testEmbeddingAction(
  prevState: TestState,
  formData: FormData
): Promise<TestState> {
  const text = formData.get('text') as string;

  if (!text || text.trim() === '') {
    return { error: 'Input text is empty', submittedText: text };
  }

  try {
    console.log(`[Test Action] Calling generateEmbedding with text: "${text}"`);
    const embedding = await generateEmbedding(text);
    console.log('[Test Action] Embedding generated successfully.');

    return {
      submittedText: text,
      result: {
        message: 'Embedding generated successfully!',
        embedding_length: embedding.length,
        embedding_preview: embedding.slice(0, 5), // Show first 5 values
      },
    };
  } catch (err: any) {
    console.error('[Test Action] Error caught:', err);
    // We want to return as much info as possible, stringified.
    const errorDetails = {
      message: err.message,
      name: err.name,
      stack: err.stack,
      stringified: err.toString(),
    };
    return {
      submittedText: text,
      error: JSON.stringify(errorDetails, null, 2),
    };
  }
}
