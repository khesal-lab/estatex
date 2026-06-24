import { NextRequest, NextResponse } from 'next/server';
import { cancelUserSubscription } from '@/lib/billing/service';
import { requireAuth } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth(request);
    const result = await cancelUserSubscription({ userId: user.uid });
    return NextResponse.json({ ok: true, ...result });
  } catch (error: any) {
    const message = String(error?.message || 'SUBSCRIPTION_CANCEL_FAILED');
    const statusByError: Record<string, number> = {
      UNAUTHORIZED: 401,
      USER_NOT_FOUND: 404,
      SUBSCRIPTION_NOT_FOUND: 404,
      LEMON_API_KEY_MISSING: 500,
    };
    let status = statusByError[message] || 500;
    if (message.startsWith('SUBSCRIPTION_CANCEL_FAILED_')) {
      const rawStatus = Number(message.replace('SUBSCRIPTION_CANCEL_FAILED_', ''));
      status = Number.isFinite(rawStatus) && rawStatus >= 400 ? rawStatus : 502;
    }
    return NextResponse.json({ error: message }, { status });
  }
}
