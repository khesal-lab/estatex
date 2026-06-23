# MakanX - Smart Real Estate Platform

This is a NextJS application built with Firebase, Genkit (AI), and Lemon Squeezy for billing.

## Environment Variables Configuration

Ensure the following variables are set for the billing system to function correctly:

- `FIREBASE_SERVICE_ACCOUNT_KEY`: (JSON string) For admin firestore access.
- `LEMON_SQUEEZY_WEBHOOK_SECRET`: The "Signing Secret" defined in your Lemon Squeezy dashboard.
- `LEMON_SQUEEZY_API_KEY`: API key from Lemon Squeezy (used to create secure checkout sessions server-side).
- `LEMON_SQUEEZY_STORE_ID`: Your Lemon Squeezy Store ID (recommended for checkout API requests).
- `LEMON_SQUEEZY_CHECKOUT_DOMAIN`: Optional checkout domain. Default is `checkout.lemonsqueezy.com`.
- `LEMON_VARIANT_ID_STARTER`: The Variant ID for the Starter plan.
- `LEMON_VARIANT_ID_PRO`: The Variant ID for the Pro plan.
- `LEMON_VARIANT_ID_TOPUP`: The Variant ID for one-time credit purchases.
- `TOPUP_CREDITS_PER_ORDER`: Number of credits granted per top-up unit (default: 10).
- `NEXT_PUBLIC_R2_PUBLIC_URL`: Public URL for image storage.
- `GEMINI_API_KEY`: API key for AI analysis and translations.

## Lemon Squeezy Webhook Setup

1. Go to **Settings > Webhooks** in your Lemon Squeezy dashboard.
2. Click **Add Webhook** or **Edit**.
3. **Callback URL**: `https://makanx.com/api/webhooks/lemon-squeezy`
4. **Signing Secret**: Use the exact value set in your `LEMON_SQUEEZY_WEBHOOK_SECRET` environment variable.
5. **What updates should we send?** (Select these EXACT events):
   - [x] `order_created`
   - [x] `subscription_created`
   - [x] `subscription_updated`
   - [x] `subscription_cancelled`
   - [x] `subscription_resumed`
   - [x] `subscription_expired`

## Development

```bash
npm run dev
```

## AI Features
The app uses Google Gemini 2.5 Flash for expert property analysis and multilingual translation across 7 languages.
