# Firebase Studio

This is a NextJS starter in Firebase Studio.

To get started, take a look at src/app/page.tsx.

## WhatsApp listing intake environment variables

For WhatsApp-based listing submission, configure these server variables:

- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_GRAPH_API_VERSION` (optional, default: `v21.0`)
- `WHATSAPP_GRAPH_BASE_URL` (optional, default: `https://graph.facebook.com`)
- `FIREBASE_SERVICE_ACCOUNT_KEY` (JSON string for server-side Firestore admin access)
