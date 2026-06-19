import { NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { requireAuth } from '@/lib/server-auth';
import { checkAndDeductCredit } from '@/lib/billing/service';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireAuth(request);
    const body = await request.json();
    const propertyId = String(body?.propertyId || '').trim();
    const idempotencyKey = String(body?.idempotencyKey || '').trim();
    if (!propertyId || !idempotencyKey) {
      return NextResponse.json({ error: 'Missing propertyId or idempotency key.' }, { status: 400 });
    }

    const db = getAdminFirestore();
    const propertyRef = db.collection('properties').doc(propertyId);
    const propertySnap = await propertyRef.get();
    if (!propertySnap.exists) {
      return NextResponse.json({ error: 'Property not found.' }, { status: 404 });
    }
    if (propertySnap.data()?.userId !== authUser.uid) {
      return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    }

    const expiresAt = Timestamp.fromDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
    const result = await checkAndDeductCredit({
      userId: authUser.uid,
      actionType: 'LISTING_RENEW',
      context: {
        idempotencyKey,
        actor: 'user',
        requestPayload: { propertyId },
        relatedEntity: { type: 'property', id: propertyId },
      },
      applyMutation: tx => {
        tx.set(
          propertyRef,
          {
            createdAt: Timestamp.now(),
            status: 'pending',
            billingMeta: {
              expiresAt,
              lastBilledAction: 'LISTING_RENEW',
            },
          },
          { merge: true }
        );
      },
    });

    return NextResponse.json({ ok: true, billing: result });
  } catch (error: any) {
    const status =
      error?.message === 'UNAUTHORIZED' ? 401 : error?.message === 'INSUFFICIENT_CREDITS' ? 402 : 500;
    return NextResponse.json({ error: error?.message || 'Renew failed.' }, { status });
  }
}
