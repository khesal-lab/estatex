'use server';

/**
 * @fileOverview An AI assistant to answer questions about a specific property.
 *
 * - propertyChat - A function that handles user questions about a property.
 * - PropertyChatInput - The input type for the propertyChat function.
 * - PropertyChatOutput - The return type for the propertyChat function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { AIAnalysisSchema } from '@/lib/property-data';

const PropertyContextSchema = z.object({
    title: z.string(),
    description: z.string().optional(),
    price: z.number(),
    features: z.array(z.string()).optional(),
    aiSummary: z.string().optional(),
    aiAnalysis: AIAnalysisSchema.optional(),
});

export const PropertyChatInputSchema = z.object({
  property: PropertyContextSchema,
  query: z.string().describe("The user's question about the property."),
});
export type PropertyChatInput = z.infer<typeof PropertyChatInputSchema>;

export const PropertyChatOutputSchema = z.object({
    answer: z.string().describe("The AI's answer to the user's question."),
});
export type PropertyChatOutput = z.infer<typeof PropertyChatOutputSchema>;

export async function propertyChat(input: PropertyChatInput): Promise<PropertyChatOutput> {
  return propertyChatFlow(input);
}

const prompt = ai.definePrompt({
    name: 'propertyChatPrompt',
    input: {schema: PropertyChatInputSchema},
    output: {schema: PropertyChatOutputSchema},
    prompt: `شما یک دستیار هوشمند و متخصص املاک هستید. وظیفه شما پاسخ به سوالات کاربر در مورد یک ملک خاص است.

ابتدا از تحلیل کارشناسی زیر به عنوان منبع اصلی دانش خود استفاده کنید:
{{#if property.aiSummary}}
- خلاصه تحلیل: {{{property.aiSummary}}}
{{/if}}
{{#if property.aiAnalysis}}
- امتیازات:
  - مناسب دانشجو: {{property.aiAnalysis.studentSuitability}}/10
  - مناسب خانواده: {{property.aiAnalysis.familySuitability}}/10
  - پتانسیل سرمایه‌گذاری: {{property.aiAnalysis.investmentPotential}}/10
  - سطح لوکس بودن: {{property.aiAnalysis.luxuryLevel}}/10
{{/if}}

سپس، از اطلاعات تکمیلی زیر برای ارائه جزئیات بیشتر استفاده کنید. فقط از اطلاعات ارائه شده در مورد ملک استفاده کنید و از خودتان چیزی اضافه نکنید. پاسخ‌های خود را به زبان فارسی، دوستانه و مفید ارائه دهید.

اطلاعات ملک:
- عنوان: {{{property.title}}}
- توضیحات: {{{property.description}}}
- قیمت: {{{property.price}}} تومان
- ویژگی‌ها: {{#if property.features}}{{#each property.features}}
    - {{{this}}}
  {{/each}}{{else}}ویژگی خاصی ثبت نشده.{{/if}}

سوال کاربر: "{{query}}"

پاسخ شما:`,
});

const propertyChatFlow = ai.defineFlow(
    {
        name: 'propertyChatFlow',
        inputSchema: PropertyChatInputSchema,
        outputSchema: PropertyChatOutputSchema,
    },
    async (input) => {
        const {output} = await prompt(input);
        return output!;
    }
);
