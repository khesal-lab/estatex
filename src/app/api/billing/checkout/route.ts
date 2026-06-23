import { NextRequest, NextResponse } from 'next/server';
import { createCheckoutForPlan } from '@/lib/billing/service';
import { requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth(request);
    const body = await request.json();
    const planId = String(body?.planId || '').trim();

    if (!planId) {
      return NextResponse.json({ error: 'Plan ID is required.' }, { status: 400 });
    }

    const checkout = await createCheckoutForPlan({
      planId,
      userId: user.uid,
      email: user.email,
    });

    return NextResponse.json({ ok: true, url: checkout.url, provider: checkout.provider });
  } catch (error: any) {
    const message = String(error?.message || 'CHECKOUT_FAILED');
    const statusByError: Record<string, number> = {
      UNAUTHORIZED: 401,
      PLAN_NOT_FOUND: 404,
      PLAN_INACTIVE: 400,
      PLAN_NOT_CONFIGURED: 400,
      PLAN_IS_FREE: 400,
    };
    const status = message.startsWith('CHECKOUT_CREATE_FAILED_') ? 502 : (statusByError[message] || 500);

    return NextResponse.json({ error: message }, { status });
  }
}
