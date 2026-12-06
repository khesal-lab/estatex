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

async function findUserByWhatsAppPhone(phone: string, phoneId: string) {
  const db = getAdminFirestore();
  const usersSnap = await db.collection('users').limit(200).get();

  for (const doc of usersSnap.docs) {
    const data = doc.data() || {};
    const rawNum = String(data.whatsappNumber || '');
    if (!rawNum) continue;

    const normalized = normalizeWhatsAppPhone(rawNum);
    if (
      whatsappWhitelistId(normalized) === phoneId ||
      digitsOnlyPhone(rawNum) === phoneId ||
      normalized === phone
    ) {
      return doc;
    }
  }

  return null;
}

export async function getLinkedWhatsAppUser(phoneValue: string) {
  const phone = normalizeRequiredPhone(phoneValue);
  const phoneId = whatsappWhitelistId(phone);
  const db = getAdminFirestore();
  const whitelistRef = db.collection('whatsappWhitelist').doc(phoneId);
  const whitelistSnap = await whitelistRef.get();
  const entry = whitelistSnap.data() || {};

  if (entry.active !== true) throw new Error('AGENT_NOT_WHITELISTED');

  let userDoc =
    typeof entry.userId === 'string' && entry.userId
      ? await db.collection('users').doc(entry.userId).get()
      : null;

  if (!userDoc || !userDoc.exists) {
    userDoc = await findUserByWhatsAppPhone(phone, phoneId);
    if (!userDoc || !userDoc.exists) {
      throw new Error('WHATSAPP_ACCOUNT_NOT_LINKED');
    }

    await whitelistRef.set(
      {
        userId: userDoc.id,
        phoneNumber: phone,
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );
    await userDoc.ref.set({ whatsappVerified: true }, { merge: true });
  } else {
    const user = userDoc.data() || {};
    const userPhoneId = whatsappWhitelistId(
      normalizeWhatsAppPhone(String(user.whatsappNumber || ''))
    );
    if (userPhoneId !== phoneId) {
      throw new Error('WHATSAPP_ACCOUNT_NOT_LINKED');
    }
    if (user.whatsappVerified !== true) {
      await userDoc.ref.set({ whatsappVerified: true }, { merge: true });
    }
  }

  return { phone, userDoc };
}
