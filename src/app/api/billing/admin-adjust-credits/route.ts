import { NextRequest, NextResponse } from 'next/server';
import { adjustUserCredits } from '@/lib/billing/service';
import { requireAdmin } from '@/lib/server-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const userId = typeof body?.userId === 'string' ? body.userId.trim() : '';
    const amount = body?.amount;
    const idempotencyKey =
      typeof body?.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';

    if (!userId || !idempotencyKey || !Number.isSafeInteger(amount) || amount === 0) {
      return NextResponse.json({ error: 'Invalid credit adjustment.' }, { status: 400 });
    }

    const result = await adjustUserCredits({
      userId,
      amount,
      idempotencyKey: `admin-ui:${admin.uid}:${idempotencyKey}`,
      actor: `admin:${admin.uid}`,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Credit adjustment failed.';
    const status =
      message === 'UNAUTHORIZED'
        ? 401
        : message === 'FORBIDDEN'
          ? 403
          : message === 'USER_NOT_FOUND'
            ? 404
            : message === 'INSUFFICIENT_CREDITS'
              ? 409
              : message === 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD'
                ? 409
                : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
