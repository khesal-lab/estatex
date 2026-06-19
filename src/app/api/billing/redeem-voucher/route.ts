import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { grantTopupCredits } from '@/lib/billing/service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireAuth(request);
    const body = await request.json();
    const code = String(body?.code || '').trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ error: 'Voucher code required.' }, { status: 400 });
    }

    const db = getAdminFirestore();
    const voucherRef = db.collection('voucherCodes').doc(code);
    let credits = 0;
    await db.runTransaction(async tx => {
      const voucherSnap = await tx.get(voucherRef);
      if (!voucherSnap.exists) throw new Error('INVALID_VOUCHER');
      const data = voucherSnap.data() || {};
      if (data.isUsed) throw new Error('VOUCHER_ALREADY_USED');
      credits = Number(data.credits || 0);
      if (credits <= 0) throw new Error('INVALID_VOUCHER');
      tx.update(voucherRef, {
        isUsed: true,
        usedBy: authUser.uid,
      });
    });

    await grantTopupCredits({
      userId: authUser.uid,
      sourceRef: `voucher:${code}`,
      amount: credits,
      actor: 'user',
    });

    return NextResponse.json({ ok: true, credits });
  } catch (error: any) {
    const status =
      error?.message === 'UNAUTHORIZED'
        ? 401
        : error?.message === 'INVALID_VOUCHER'
          ? 404
          : error?.message === 'VOUCHER_ALREADY_USED'
            ? 409
            : 500;
    return NextResponse.json({ error: error?.message || 'Voucher redeem failed.' }, { status });
  }
}
