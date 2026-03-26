'use server';

/**
 * @fileOverview AI flow to synchronize and translate all property fields across 7 languages.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const LocalizedStringSchema = z.object({
  fa: z.string(),
  en: z.string(),
  ar: z.string(),
  tr: z.string(),
  ru: z.string(),
  de: z.string(),
  uk: z.string(),
});

const SyncTranslationsInputSchema = z.object({
  title: z.string(),
  description: z.string(),
  summary: z.string(),
  interiorFeatures: z.array(z.string()),
  exteriorFeatures: z.array(z.string()),
  viewFeatures: z.array(z.string()),
  sourceLanguage: z.string(),
});
export type SyncTranslationsInput = z.infer<typeof SyncTranslationsInputSchema>;

const SyncTranslationsOutputSchema = z.object({
  title: LocalizedStringSchema,
  description: LocalizedStringSchema,
  summary: LocalizedStringSchema,
  interiorFeatures: z.array(LocalizedStringSchema),
  exteriorFeatures: z.array(LocalizedStringSchema),
  viewFeatures: z.array(LocalizedStringSchema),
});
export type SyncTranslationsOutput = z.infer<typeof SyncTranslationsOutputSchema>;

export async function syncPropertyTranslations(
  input: SyncTranslationsInput
): Promise<SyncTranslationsOutput> {
  return syncPropertyTranslationsFlow(input);
}

const syncPropertyTranslationsFlow = ai.defineFlow(
  {
    name: 'syncPropertyTranslationsFlow',
    inputSchema: SyncTranslationsInputSchema,
    outputSchema: SyncTranslationsOutputSchema,
  },
  async (input) => {
    const prompt = ai.definePrompt({
      name: 'syncPropertyTranslationsPrompt',
      input: { schema: SyncTranslationsInputSchema },
      output: { schema: SyncTranslationsOutputSchema },
      prompt: `You are a professional real estate translator.
      
      Translate and synchronize the following property details from {{{sourceLanguage}}} into all 7 supported languages:
      fa (Persian), en (English), ar (Arabic), tr (Turkish), ru (Russian), de (German), uk (Ukrainian).
      
      Maintain the professional tone and ensure technical real estate terms are accurate in each target language.
      
      INPUT:
      Title: {{{title}}}
      Description: {{{description}}}
      Summary: {{{summary}}}
      Interior Features: {{#each interiorFeatures}}- {{{this}}}\n{{/each}}
      Exterior Features: {{#each exteriorFeatures}}- {{{this}}}\n{{/each}}
      View Features: {{#each viewFeatures}}- {{{this}}}\n{{/each}}
      
      Return the result as JSON matching the schema.`,
    });

    const { output } = await prompt(input);
    if (!output) throw new Error('Translation synchronization failed.');
    return output;
  }
);
