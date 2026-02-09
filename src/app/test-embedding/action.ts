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

  try {
    // 1. Input Validation (as per user's example)
    if (!text || text.trim() === "") {
      throw new Error("Input Validation Failed: The text field cannot be empty.");
    }

    console.log(`[Test Action] Calling generateEmbedding with text: "${text}"`);
    const embedding = await generateEmbedding(text);
    console.log('[Test Action] Received response from generateEmbedding.');

    // 2. Output Validation (as per user's example)
    if (!embedding || !Array.isArray(embedding) || embedding.length === 0) {
      // The raw response might be useful for debugging why the embedding is invalid
      throw new Error("Output Validation Failed: The AI service returned an empty or invalid embedding.");
    }

    // 3. Success
    console.log('[Test Action] Embedding is valid.');
    return {
      submittedText: text,
      result: {
        message: 'Test Successful: Embedding generated!',
        embedding_length: embedding.length,
        embedding_preview: embedding.slice(0, 5),
      },
    };

  } catch (err: any) {
    // This catches errors from input validation, output validation, or the service call itself.
    console.error('[Test Action] An exception was caught:', err);
    return {
      submittedText: text,
      // Return the specific error message thrown in the try block.
      error: `Test Failed: ${err.message}`,
    };
  }
}
