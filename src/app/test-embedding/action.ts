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
    // 1. Input Validation
    if (!text || text.trim() === "") {
      throw new Error("❌ ورودی متن خالی است (Input Validation Failed)");
    }
    console.log("➡️  ورودی به سرویس:", `"${text}"`);

    const embedding = await generateEmbedding(text);
    
    // Log the raw response for debugging
    console.log("⬅️  پاسخ سرویس:", JSON.stringify(embedding, null, 2));

    // 2. Output Validation
    if (!embedding || !Array.isArray(embedding) || embedding.length === 0) {
      // The raw response might be useful for debugging why the embedding is invalid
      throw new Error("❌ پاسخ سرویس امبدینگ معتبر نیست (Output Validation Failed)");
    }

    // 3. Success
    console.log('✅ امبدینگ معتبر است (Embedding is valid).');
    return {
      submittedText: text,
      result: {
        message: '✅ تست موفق: امبدینگ تولید شد!',
        embedding_length: embedding.length,
        embedding_preview: embedding.slice(0, 5),
      },
    };

  } catch (err: any) {
    // This catches errors from input validation, output validation, or the service call itself.
    console.error("🔥 خطا در تولید امبدینگ:", err);
    return {
      submittedText: text,
      // Return the specific error message thrown in the try block.
      error: `🔥 تست ناموفق: ${err.message}`,
    };
  }
}
