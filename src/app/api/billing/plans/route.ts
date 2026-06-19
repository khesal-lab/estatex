import { NextRequest, NextResponse } from 'next/server';
import { listBillingPlans, upsertBillingPlan } from '@/lib/billing/service';
import { requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    const plans = await listBillingPlans();
    return NextResponse.json({ ok: true, plans });
  } catch (error: any) {
    const status = error?.message === 'UNAUTHORIZED' ? 401 : error?.message === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: error?.message || 'Cannot list plans.' }, { status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAdmin(request);
    const body = await request.json();
    const planId = String(body?.planId || '').trim();
    if (!planId) return NextResponse.json({ error: 'planId is required.' }, { status: 400 });

    await upsertBillingPlan({
      planId,
      name: String(body?.name || '').trim(),
      durationMonths: Number(body?.durationMonths || 3),
      monthlyIncludedCredits: Number(body?.monthlyIncludedCredits || 0),
      priceCents: Number(body?.priceCents || 0),
      currency: 'USD',
      lemonVariantId: String(body?.lemonVariantId || '').trim(),
      active: Boolean(body?.active),
      updatedBy: user.uid,
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    const status = error?.message === 'UNAUTHORIZED' ? 401 : error?.message === 'FORBIDDEN' ? 403 : 500;
    return NextResponse.json({ error: error?.message || 'Cannot save plan.' }, { status });
  }
}
