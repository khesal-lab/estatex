import { NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { requireAuth, isAdminUser } from '@/lib/server-auth';
import { checkAndDeductCredit } from '@/lib/billing/service';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';

function normalizeTimestamp(value: unknown): unknown {
  if (value && typeof value === 'object' && 'seconds' in (value as any)) {
    return value;
  }
  if (typeof value === 'string' || value instanceof Date) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return Timestamp.fromDate(parsed);
  }
  return value;
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireAuth(request);
    const body = await request.json();
    const idempotencyKey = String(body?.idempotencyKey || '').trim();
    const isEdit = Boolean(body?.isEdit);
    const propertyData = body?.propertyData;
    const propertyId = body?.propertyId ? String(body.propertyId) : null;

    if (!idempotencyKey || !propertyData || typeof propertyData !== 'object') {
      return NextResponse.json({ error: 'Invalid publish request.' }, { status: 400 });
    }

    const db = getAdminFirestore();
    const userId = authUser.uid;
    const isUserAdmin = isAdminUser(authUser);

    if (isEdit) {
      if (!propertyId) {
        return NextResponse.json({ error: 'Missing propertyId for edit.' }, { status: 400 });
      }
      const propertyRef = db.collection('properties').doc(propertyId);
      const propertySnap = await propertyRef.get();
      if (!propertySnap.exists) {
        return NextResponse.json({ error: 'Property not found.' }, { status: 404 });
      }
      
      const existingData = propertySnap.data();
      const originalOwnerId = existingData?.userId;

      // Check permissions: Must be owner OR admin
      if (originalOwnerId !== userId && !isUserAdmin) {
        return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
      }

      // Preserve original owner and creation date unless explicitly forced
      const finalUserId = originalOwnerId || userId;
      const createdAt = normalizeTimestamp(propertyData.createdAt) ?? (existingData?.createdAt || Timestamp.now());
      const billingExpiresAt = Timestamp.fromDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

      const normalizedData = {
        ...propertyData,
        userId: finalUserId,
        createdAt,
        billingMeta: {
          ...(propertyData.billingMeta || {}),
          expiresAt: billingExpiresAt,
          lastBilledAction: 'AI_EDIT',
        },
      };

      await propertyRef.set(normalizedData, { merge: true });
      return NextResponse.json({ ok: true, propertyId, billing: { charged: false } });
    }

    // Creating new property
    const propertyRef = db.collection('properties').doc();
    const createdAt = normalizeTimestamp(propertyData.createdAt) ?? Timestamp.now();
    const billingExpiresAt = Timestamp.fromDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

    const normalizedData = {
      ...propertyData,
      userId,
      createdAt,
      billingMeta: {
        ...(propertyData.billingMeta || {}),
        expiresAt: billingExpiresAt,
        lastBilledAction: 'LISTING_CREATE',
      },
    };

    const result = await checkAndDeductCredit({
      userId,
      actionType: 'LISTING_CREATE',
      context: {
        idempotencyKey,
        actor: isUserAdmin ? 'admin' : 'user',
        requestPayload: { propertyData: normalizedData, propertyId: propertyRef.id },
        relatedEntity: { type: 'property', id: propertyRef.id },
      },
      applyMutation: tx => {
        tx.set(propertyRef, normalizedData);
      },
    });

    return NextResponse.json({ ok: true, propertyId: propertyRef.id, billing: result });
  } catch (error: any) {
    const status =
      error?.message === 'UNAUTHORIZED'
        ? 401
        : error?.message === 'INSUFFICIENT_CREDITS'
          ? 402
          : error?.message === 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD'
            ? 409
            : 500;
    return NextResponse.json({ error: error?.message || 'Publish failed.' }, { status });
  }
}
