'use server';

/**
 * @fileOverview AI flow to synchronize and translate all property fields across 7 languages.
 * Version 2026 - Supports Voice assets and SEO metadata.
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
  voice_primer: z.string().optional(),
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
  voice_primer: LocalizedStringSchema,
  interiorFeatures: z.array(LocalizedStringSchema),
  exteriorFeatures: z.array(LocalizedStringSchema),
  viewFeatures: z.array(LocalizedStringSchema),
  seo_keywords: LocalizedStringSchema,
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
      prompt: `You are a professional real estate translator for MakanX.
      
      Translate and synchronize the following property details from {{{sourceLanguage}}} into:
      fa, en, ar, tr, ru, de, uk.
      
      Maintain a professional, persuasive tone suitable for international investors.
      
      INPUT:
      Title: {{{title}}}
      Description: {{{description}}}
      Summary: {{{summary}}}
      Voice Primer (Existing): {{{voice_primer}}}
      Interior Features: {{#each interiorFeatures}}- {{{this}}}\n{{/each}}
      Exterior Features: {{#each exteriorFeatures}}- {{{this}}}\n{{/each}}
      View Features: {{#each viewFeatures}}- {{{this}}}\n{{/each}}
      
      CRITICAL INSTRUCTIONS FOR VERSION 2026:
      1. If "Voice Primer" is missing, too short, or irrelevant, GENERATE a new compelling 3-second opening hook for each language based on the property's strongest selling points.
      2. Generate high-intent SEO Keywords for each language based on common real estate search trends in Turkey and UAE.
      
      Return JSON matching the schema.`,
    });

    const { output } = await prompt(input);
    if (!output) throw new Error('Translation synchronization failed.');
    return output;
  }
);
