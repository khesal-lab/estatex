import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  computeWebhookSignature,
  grantTopupCredits,
  markWebhookProcessed,
  setUserSubscriptionState,
} from '@/lib/billing/service';

export const runtime = 'nodejs';

type LemonWebhookPayload = {
  meta?: {
    event_name?: string;
    custom_data?: {
      user_id?: string;
    };
  };
  data?: {
    id?: string;
    attributes?: Record<string, any>;
  };
};

function toPlanId(variantId?: string): 'free' | 'starter' | 'pro' {
  const starter = process.env.LEMON_VARIANT_ID_STARTER;
  const pro = process.env.LEMON_VARIANT_ID_PRO;
  if (variantId && pro && variantId === pro) return 'pro';
  if (variantId && starter && variantId === starter) return 'starter';
  return 'free';
}

function resolveUserId(payload: LemonWebhookPayload): string | null {
  return (
    payload?.meta?.custom_data?.user_id ||
    payload?.data?.attributes?.custom_data?.user_id ||
    payload?.data?.attributes?.user_id ||
    null
  );
}

export async function POST(request: NextRequest) {
  const signingSecret = process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;
  if (!signingSecret) {
    return NextResponse.json({ error: 'Missing webhook signing secret.' }, { status: 500 });
  }

  const rawBody = await request.text();
  const signature = (request.headers.get('x-signature') || '').trim();
  if (!signature) {
    return NextResponse.json({ error: 'Missing X-Signature.' }, { status: 401 });
  }

  const expected = computeWebhookSignature(rawBody, signingSecret);
  const valid = (() => {
    try {
      const expectedBuffer = Buffer.from(expected, 'hex');
      const providedBuffer = Buffer.from(signature, 'hex');
      return expectedBuffer.length > 0 &&
        expectedBuffer.length === providedBuffer.length &&
        crypto.timingSafeEqual(expectedBuffer, providedBuffer);
    } catch {
      return false;
    }
  })();

  if (!valid) {
    return NextResponse.json({ error: 'Invalid signature.' }, { status: 401 });
  }

  let payload: LemonWebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const eventName = payload?.meta?.event_name || 'unknown';
  const eventId = String(payload?.data?.id || hashPayload(rawBody));
  const payloadHash = hashPayload(rawBody);
  
  // 1. Idempotency Check: Don't process the same webhook event twice
  const firstProcess = await markWebhookProcessed({
    eventId,
    eventName,
    signatureValid: true,
    payloadHash,
  });

  if (!firstProcess) {
    return NextResponse.json({ ok: true, deduplicated: true });
  }

  const userId = resolveUserId(payload);
  if (!userId) {
    return NextResponse.json({ ok: true, ignored: 'no_user_id' });
  }

  const attrs = payload?.data?.attributes || {};
  const variantId = String(attrs.variant_id || attrs.first_subscription_item?.variant_id || '');
  const subscriptionId = attrs.subscription_id || attrs.id || null;
  const customerId = attrs.customer_id || attrs.customer?.id || null;
  
  // 2. Extract Timing Assets (Billing Anchor & Next Reset)
  const renewsAtRaw = attrs.renews_at || attrs.ends_at;
  const nextResetAt = renewsAtRaw ? new Date(renewsAtRaw) : null;
  const anchorDay = nextResetAt && !isNaN(nextResetAt.getTime()) ? nextResetAt.getUTCDate() : new Date().getUTCDate();

  // 3. Handle Subscription Lifecycle Events
  const isCreated = eventName.includes('subscription_created');
  const isUpdated = eventName.includes('subscription_updated') || eventName.includes('subscription_resumed');
  const lemonStatus = String(attrs.status || '').toLowerCase();
  const shouldMarkCanceled = Boolean(attrs.cancelled) || lemonStatus.includes('cancel');
  const resolvedStatus = shouldMarkCanceled ? 'canceled' : 'active';

  if (isCreated || isUpdated) {
    await setUserSubscriptionState({
      userId,
      planId: toPlanId(variantId),
      subscriptionStatus: resolvedStatus,
      lemonCustomerId: customerId ? String(customerId) : undefined,
      lemonSubscriptionId: subscriptionId ? String(subscriptionId) : undefined,
      billingAnchorDay: anchorDay,
      nextResetAt: nextResetAt && !isNaN(nextResetAt.getTime()) ? nextResetAt : undefined,
      forceImmediateGrant: isCreated && !shouldMarkCanceled // Grant first month's credits atomically on creation
    });
    return NextResponse.json({ ok: true });
  }

  if (eventName.includes('subscription_cancelled') || eventName.includes('subscription_expired')) {
    await setUserSubscriptionState({
      userId,
      planId: toPlanId(variantId),
      subscriptionStatus: eventName.includes('cancelled') ? 'canceled' : 'expired',
      lemonCustomerId: customerId ? String(customerId) : undefined,
      lemonSubscriptionId: subscriptionId ? String(subscriptionId) : undefined,
    });
    return NextResponse.json({ ok: true });
  }

  // 4. Handle One-time Top-up Purchases
  if (eventName.includes('order_created')) {
    const topupVariantId = process.env.LEMON_VARIANT_ID_TOPUP || '';
    if (topupVariantId && variantId === topupVariantId) {
      const quantity = Number(attrs.quantity || 1);
      const creditsPerUnit = Number(process.env.TOPUP_CREDITS_PER_ORDER || 10);
      const totalCredits = Math.max(1, quantity) * Math.max(1, creditsPerUnit);
      await grantTopupCredits({
        userId,
        sourceRef: `lemon-order:${payload?.data?.id || payloadHash}`,
        amount: totalCredits,
        actor: 'webhook',
      });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true, ignored: eventName });
}

function hashPayload(input: string) {
  return crypto.createHash('sha256').update(input).digest('hex');
}
