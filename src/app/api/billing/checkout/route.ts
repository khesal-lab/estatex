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
      return NextResponse.json({ error: 'planId is required.' }, { status: 400 });
    }

    const checkout = await createCheckoutForPlan({
      planId,
      userId: user.uid,
      email: user.email,
    });

    return NextResponse.json({ ok: true, url: checkout.url, provider: checkout.provider });
  } catch (error: any) {
    const message = String(error?.message || 'CHECKOUT_FAILED');
    const status =
      message === 'UNAUTHORIZED'
        ? 401
        : message === 'PLAN_NOT_FOUND'
          ? 404
          : message === 'PLAN_INACTIVE' || message === 'PLAN_NOT_CONFIGURED' || message === 'PLAN_IS_FREE'
            ? 400
            : 500;

    return NextResponse.json({ error: message }, { status });
  }
}
