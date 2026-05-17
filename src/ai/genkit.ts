import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';

// Check for the API key but do not throw an error to prevent server crashes.
// The AI features will fail at runtime if the key is missing, but the app itself will run.
if (!process.env.GEMINI_API_KEY) {
  console.warn(
    "\n[makanX.com AI Warning] The 'GEMINI_API_KEY' environment variable is missing." +
    "\nAll AI features (search, analysis, chat) will fail until the key is provided." +
    "\nPlease get a key from Google AI Studio and configure it as a secret for your App Hosting backend.\n"
  );
}

export const ai = genkit({
  plugins: [googleAI()], // The googleAI plugin will use the environment variable when it makes a call
  model: 'googleai/gemini-2.5-flash', // Switched to Gemini 2.5 Flash for optimal speed and intelligence
});
