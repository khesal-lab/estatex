import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { Timestamp } from 'firebase-admin/firestore';
import { digitsOnlyPhone, normalizeWhatsAppPhone } from '@/lib/whatsapp-ingest-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const phoneValue = typeof body.phone === 'string' ? body.phone : '';
    const phone = normalizeWhatsAppPhone(phoneValue);
    if (!userId || !phone) {
      return NextResponse.json({ error: 'Invalid user or phone number.' }, { status: 400 });
    }

    const db = getAdminFirestore();
    const phoneId = digitsOnlyPhone(phone);
    const userRef = db.collection('users').doc(userId);
    const whitelistRef = db.collection('whatsappWhitelist').doc(phoneId);

    await db.runTransaction(async tx => {
      const userSnap = await tx.get(userRef);
      const whitelistSnap = await tx.get(whitelistRef);
      const existingLinks = await tx.get(
        db.collection('whatsappWhitelist').where('userId', '==', userId)
      );

      if (!userSnap.exists) throw new Error('USER_NOT_FOUND');
      const whitelist = whitelistSnap.data() || {};
      if (whitelist.active !== true) throw new Error('WHATSAPP_PHONE_NOT_ACTIVE');
      if (whitelist.userId && whitelist.userId !== userId) {
        throw new Error('WHATSAPP_PHONE_ALREADY_LINKED');
      }
      if (existingLinks.docs.some(doc => doc.id !== phoneId && doc.data().active === true)) {
        throw new Error('USER_ALREADY_HAS_ACTIVE_WHATSAPP');
      }

      tx.set(
        whitelistRef,
        {
          phoneNumber: phone,
          userId,
          updatedAt: Timestamp.now(),
          updatedBy: `admin:${admin.uid}`,
        },
        { merge: true }
      );
      tx.update(userRef, { whatsappNumber: phone, whatsappVerified: true });
    });

    return NextResponse.json({ ok: true, phoneNumber: phone, userId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to link WhatsApp number.';
    const status =
      message === 'UNAUTHORIZED'
        ? 401
        : message === 'FORBIDDEN'
          ? 403
          : message === 'USER_NOT_FOUND'
            ? 404
            : message === 'WHATSAPP_PHONE_NOT_ACTIVE'
              ? 409
              : message === 'WHATSAPP_PHONE_ALREADY_LINKED' ||
                  message === 'USER_ALREADY_HAS_ACTIVE_WHATSAPP'
                ? 409
                : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
