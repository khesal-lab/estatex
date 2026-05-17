'use server';

/**
 * @fileOverview AI flow to handle voice search by transcribing audio and generating embeddings.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { generateEmbedding } from './generate-embedding';

const VoiceSearchInputSchema = z.object({
  audioDataUri: z.string().describe("Audio data URI of the user's search query."),
});
export type VoiceSearchInput = z.infer<typeof VoiceSearchInputSchema>;

const VoiceSearchOutputSchema = z.object({
  query: z.string().describe("The transcribed text from the audio."),
  embedding: z.array(z.number()).describe("The vector embedding of the transcribed text."),
});
export type VoiceSearchOutput = z.infer<typeof VoiceSearchOutputSchema>;

export async function voiceSearch(input: VoiceSearchInput): Promise<VoiceSearchOutput> {
  return voiceSearchFlow(input);
}

const voiceSearchFlow = ai.defineFlow(
  {
    name: 'voiceSearchFlow',
    inputSchema: VoiceSearchInputSchema,
    outputSchema: VoiceSearchOutputSchema,
  },
  async (input) => {
    // 1. Transcribe the audio using the latest Gemini 2.0 Flash
    const result = await ai.generate({
      model: 'googleai/gemini-2.0-flash',
      prompt: [
        { media: { url: input.audioDataUri } },
        { text: "Transcribe this real estate search query accurately. Only return the transcribed text in its original language. Be concise." }
      ],
    });

    const queryText = result.text || '';
    if (!queryText.trim()) {
      throw new Error("Could not understand the search query.");
    }

    // 2. Generate embedding for the transcribed text
    const embedding = await generateEmbedding(queryText);

    return {
      query: queryText,
      embedding,
    };
  }
);
