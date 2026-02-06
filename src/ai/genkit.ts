import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';

if (!process.env.GEMINI_API_KEY) {
  throw new Error(
    "The 'GEMINI_API_KEY' environment variable is missing. This key is required for all AI features to function. Please get a key from Google AI Studio and configure it as a secret for your App Hosting backend."
  );
}

export const ai = genkit({
  plugins: [googleAI()],
  model: 'googleai/gemini-1.5-pro-preview-0409',
});
