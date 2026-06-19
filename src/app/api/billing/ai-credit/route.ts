import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server-auth';
import { checkAndDeductCredit, rollbackReservedCredit } from '@/lib/billing/service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth(request);
    const body = await request.json();
    const phase = String(body?.phase || 'reserve').trim();
    const idempotencyKey = String(body?.idempotencyKey || '').trim();
    const aiJobId = String(body?.aiJobId || '').trim();
    if (!idempotencyKey || !aiJobId) {
      return NextResponse.json({ error: 'idempotencyKey and aiJobId are required.' }, { status: 400 });
    }

    if (phase === 'rollback') {
      await rollbackReservedCredit({
        userId: user.uid,
        idempotencyKey,
        requestPayload: { aiJobId },
        relatedEntity: { type: 'aiJob', id: aiJobId },
        actor: 'system',
      });
      return NextResponse.json({ ok: true, phase: 'rollback' });
    }

    const result = await checkAndDeductCredit({
      userId: user.uid,
      actionType: 'AI_EDIT',
      context: {
        idempotencyKey,
        actor: 'user',
        requestPayload: { aiJobId },
        relatedEntity: { type: 'aiJob', id: aiJobId },
      },
    });
    return NextResponse.json({ ok: true, phase: 'reserve', billing: result });
  } catch (error: any) {
    const status =
      error?.message === 'UNAUTHORIZED' ? 401 : error?.message === 'INSUFFICIENT_CREDITS' ? 402 : 500;
    return NextResponse.json({ error: error?.message || 'AI credit flow failed.' }, { status });
  }
}
