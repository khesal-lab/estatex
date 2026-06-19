import { NextRequest, NextResponse } from 'next/server';
import { refreshMonthlySubscriptionCredits } from '@/lib/billing/service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const cronSecret = process.env.BILLING_CRON_SECRET;
  const token = request.headers.get('x-cron-secret');
  if (!cronSecret || token !== cronSecret) {
    return NextResponse.json({ error: 'Unauthorized cron invocation.' }, { status: 401 });
  }

  try {
    const result = await refreshMonthlySubscriptionCredits();
    return NextResponse.json({ ok: true, ...result });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Monthly reset failed.' }, { status: 500 });
  }
}
