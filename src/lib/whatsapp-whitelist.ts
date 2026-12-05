import { Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { digitsOnlyPhone, normalizeWhatsAppPhone } from '@/lib/whatsapp-ingest-auth';

function normalizeRequiredPhone(phoneValue: string) {
  const phone = normalizeWhatsAppPhone(phoneValue);
  if (!phone) throw new Error('INVALID_PHONE');
  return phone;
}

export function whatsappWhitelistId(phone: string) {
  return digitsOnlyPhone(phone);
}

export async function syncWhatsAppWhitelist(params: {
  phone: string;
  active: boolean;
  contactName?: string;
  syncId: string;
}) {
  const phone = normalizeRequiredPhone(params.phone);
  const phoneId = whatsappWhitelistId(phone);
  const db = getAdminFirestore();
  const whitelistRef = db.collection('whatsappWhitelist').doc(phoneId);
  const syncRef = db.collection('whatsappWhitelistEvents').doc(params.syncId);
  const requestFingerprint = JSON.stringify({
    phoneId,
    active: params.active,
    contactName: params.contactName || '',
  });

  return db.runTransaction(async tx => {
    const syncSnap = await tx.get(syncRef);
    if (syncSnap.exists) {
      if (syncSnap.data()?.requestFingerprint !== requestFingerprint) {
        throw new Error('WHITELIST_SYNC_ID_REUSED');
      }
      return { phoneNumber: phone, active: params.active, reused: true };
    }

    const whitelistSnap = await tx.get(whitelistRef);
    const previous = whitelistSnap.data() || {};
    const userRef =
      typeof previous.userId === 'string' ? db.collection('users').doc(previous.userId) : null;
    const userSnap = userRef ? await tx.get(userRef) : null;
    const userPhoneMatches =
      userSnap?.exists &&
      whatsappWhitelistId(normalizeWhatsAppPhone(String(userSnap.data()?.whatsappNumber || ''))) ===
        phoneId;
    tx.set(
      whitelistRef,
      {
        phoneNumber: phone,
        active: params.active,
        contactName: params.contactName || null,
        updatedAt: Timestamp.now(),
        updatedBy: 'whatsapp_script',
        ...(typeof previous.userId === 'string' ? { userId: previous.userId } : {}),
      },
      { merge: true }
    );

    if (userRef && userSnap?.exists && userPhoneMatches) {
      tx.update(userRef, { whatsappVerified: params.active });
    }

    tx.set(syncRef, {
      requestFingerprint,
      phoneId,
      active: params.active,
      createdAt: Timestamp.now(),
    });

    return { phoneNumber: phone, active: params.active, reused: false };
  });
}

export async function linkWhatsAppNumberToUser(userId: string, phoneValue: string) {
  const phone = phoneValue.trim() ? normalizeRequiredPhone(phoneValue) : '';
  const db = getAdminFirestore();
  const userRef = db.collection('users').doc(userId);

  return db.runTransaction(async tx => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw new Error('USER_NOT_FOUND');

    if (!phone) {
      tx.update(userRef, { whatsappNumber: '', whatsappVerified: false });
      return { phoneNumber: '', whatsappVerified: false };
    }

    const phoneId = whatsappWhitelistId(phone);
    const whitelistRef = db.collection('whatsappWhitelist').doc(phoneId);
    const whitelistSnap = await tx.get(whitelistRef);
    const whitelist = whitelistSnap.data() || {};
    const active = whitelist.active === true;
    const alreadyLinked = active && whitelist.userId === userId;

    if (active && whitelist.userId && whitelist.userId !== userId) {
      throw new Error('WHATSAPP_PHONE_ALREADY_LINKED');
    }

    tx.update(userRef, {
      whatsappNumber: phone,
      whatsappVerified: alreadyLinked,
    });

    return { phoneNumber: phone, whatsappVerified: alreadyLinked };
  });
}

export async function getUserWhatsAppStatus(userId: string) {
  const db = getAdminFirestore();
  const userRef = db.collection('users').doc(userId);
  return db.runTransaction(async tx => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw new Error('USER_NOT_FOUND');

    const user = userSnap.data() || {};
    const phone = normalizeWhatsAppPhone(String(user.whatsappNumber || ''));
    let verified = false;

    if (phone) {
      const phoneId = whatsappWhitelistId(phone);
      const whitelistSnap = await tx.get(db.collection('whatsappWhitelist').doc(phoneId));
      const entry = whitelistSnap.data() || {};
      verified =
        entry.active === true &&
        entry.userId === userId &&
        whatsappWhitelistId(String(entry.phoneNumber || '')) === phoneId;
    }

    if (user.whatsappVerified !== verified) {
      tx.update(userRef, { whatsappVerified: verified });
    }

    return { phoneNumber: phone, whatsappVerified: verified };
  });
}

export async function getLinkedWhatsAppUser(phoneValue: string) {
  const phone = normalizeRequiredPhone(phoneValue);
  const phoneId = whatsappWhitelistId(phone);
  const db = getAdminFirestore();
  const whitelistSnap = await db.collection('whatsappWhitelist').doc(phoneId).get();
  const entry = whitelistSnap.data() || {};

  if (entry.active !== true) throw new Error('AGENT_NOT_WHITELISTED');
  if (typeof entry.userId !== 'string' || !entry.userId) {
    throw new Error('WHATSAPP_ACCOUNT_NOT_LINKED');
  }

  const userDoc = await db.collection('users').doc(entry.userId).get();
  if (!userDoc.exists) throw new Error('WHATSAPP_ACCOUNT_NOT_LINKED');

  const user = userDoc.data() || {};
  if (
    user.whatsappVerified !== true ||
    whatsappWhitelistId(normalizeWhatsAppPhone(String(user.whatsappNumber || ''))) !== phoneId
  ) {
    throw new Error('WHATSAPP_ACCOUNT_NOT_LINKED');
  }

  return { phone, userDoc };
}
