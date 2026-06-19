import crypto from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';
import {
  BillingPlan,
  BillingPlanId,
  CreditActionType,
  CreditAccount,
  CreditBucket,
  DeductContext,
  UserBillingState,
} from '@/lib/billing/types';

const DEFAULT_PLANS: Record<BillingPlanId, Omit<BillingPlan, 'updatedAt' | 'updatedBy'>> = {
  free: {
    name: 'Free',
    durationMonths: 0,
    monthlyIncludedCredits: 0,
    priceCents: 0,
    currency: 'USD',
    lemonVariantId: '',
    active: true,
  },
  starter: {
    name: 'Starter',
    durationMonths: 3,
    monthlyIncludedCredits: 15,
    priceCents: 7900,
    currency: 'USD',
    lemonVariantId: '',
    active: true,
  },
  pro: {
    name: 'Pro',
    durationMonths: 3,
    monthlyIncludedCredits: 40,
    priceCents: 14900,
    currency: 'USD',
    lemonVariantId: '',
    active: true,
  },
};

type ConsumeSelection = { bucketRefPath: string; amount: number; bucketType: CreditBucket['type']; bucketExpiresAt?: Date | null };

const IDEMPOTENCY_WINDOW_DAYS = 3;

function hash(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function stableStringify(input: unknown): string {
  if (input === null || typeof input !== 'object') return JSON.stringify(input);
  if (Array.isArray(input)) return `[${input.map(stableStringify).join(',')}]`;
  return `{${Object.keys(input as Record<string, unknown>)
    .sort()
    .map(key => `${JSON.stringify(key)}:${stableStringify((input as Record<string, unknown>)[key])}`)
    .join(',')}}`;
}

function nextMonthAnchor(now: Date, anchorDay?: number): Date {
  const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  target.setUTCMonth(target.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(anchorDay || now.getUTCDate(), lastDay));
  target.setUTCHours(now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds());
  return target;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

function convertToDateOrNull(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value?.toDate === 'function') return value.toDate();
  return null;
}

function isIncludedBucket(type: CreditBucket['type']) {
  return type === 'FREE_TRIAL' || type === 'SUBSCRIPTION_MONTHLY';
}

export async function ensureDefaultBillingPlans() {
  const db = getAdminFirestore();
  const now = Timestamp.now();
  const batch = db.batch();
  (Object.keys(DEFAULT_PLANS) as BillingPlanId[]).forEach(planId => {
    const ref = db.collection('billingPlans').doc(planId);
    batch.set(
      ref,
      {
        ...DEFAULT_PLANS[planId],
        updatedAt: now,
        updatedBy: 'system',
      },
      { merge: true }
    );
  });
  await batch.commit();
}

/**
 * Bootstraps a user billing state during first authenticated signup.
 * For new users, it creates the user profile + free-trial credit bucket (3 credits / 30 days).
 * For existing users, it only backfills missing billing metadata without overwriting prior data.
 */
export async function bootstrapUserBilling(params: {
  uid: string;
  displayName: Record<string, string>;
  email: string;
  photoURL: string;
  bio: Record<string, string>;
  phoneNumber?: string;
}) {
  const db = getAdminFirestore();
  const userRef = db.collection('users').doc(params.uid);
  const accountRef = db.collection('creditAccounts').doc(params.uid);
  const trialRef = accountRef.collection('buckets').doc(`trial-${params.uid}`);
  const nowDate = new Date();
  const nowTs = Timestamp.fromDate(nowDate);
  const trialEndDate = new Date(nowDate);
  trialEndDate.setUTCDate(trialEndDate.getUTCDate() + 30);

  await db.runTransaction(async tx => {
    const userSnap = await tx.get(userRef);
    if (userSnap.exists) {
      const existing = userSnap.data() || {};
      const billing = existing.billing || {};
      tx.set(
        userRef,
        {
          billing: {
            planId: billing.planId || 'free',
            subscriptionStatus: billing.subscriptionStatus || 'trialing',
            trialEndsAt: billing.trialEndsAt || Timestamp.fromDate(trialEndDate),
            schemaVersion: 1,
          } as UserBillingState,
        },
        { merge: true }
      );
      return;
    }

    tx.set(userRef, {
      uid: params.uid,
      displayName: params.displayName,
      email: params.email,
      photoURL: params.photoURL,
      phoneNumber: params.phoneNumber || null,
      createdAt: nowTs,
      bio: params.bio,
      listingCredits: 3,
      billing: {
        planId: 'free',
        subscriptionStatus: 'trialing',
        trialEndsAt: Timestamp.fromDate(trialEndDate),
        schemaVersion: 1,
      } as UserBillingState,
    });

    tx.set(accountRef, {
      userId: params.uid,
      includedAvailable: 3,
      topupAvailable: 0,
      updatedAt: nowTs,
    } as CreditAccount);

    tx.set(trialRef, {
      type: 'FREE_TRIAL',
      sourceRef: `signup:${params.uid}`,
      granted: 3,
      remaining: 3,
      expiresAt: Timestamp.fromDate(trialEndDate),
      createdAt: nowTs,
    } as CreditBucket);
  });
}

/**
 * Atomically deducts one credit with idempotency enforcement.
 * Replayed requests with the same idempotency key and same fingerprint return prior result.
 * Throws INSUFFICIENT_CREDITS when no eligible bucket exists, and
 * IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD for key misuse.
 * applyMutation allows billing and domain writes (e.g., listing creation) in the same transaction.
 */
export async function checkAndDeductCredit(params: {
  userId: string;
  actionType: CreditActionType;
  context: DeductContext;
  applyMutation?: (tx: FirebaseFirestore.Transaction, meta: { ledgerIds: string[] }) => Promise<void> | void;
}) {
  const db = getAdminFirestore();
  const now = new Date();
  const nowTs = Timestamp.fromDate(now);
  const requestFingerprint = hash(
    stableStringify({
      userId: params.userId,
      actionType: params.actionType,
      payload: params.context.requestPayload,
      related: params.context.relatedEntity || null,
    })
  );
  const idempotencyKeyHash = hash(params.context.idempotencyKey.trim());
  const idempotencyRef = db.collection('idempotencyKeys').doc(`${params.userId}_${idempotencyKeyHash}`);
  const accountRef = db.collection('creditAccounts').doc(params.userId);
  const userRef = db.collection('users').doc(params.userId);
  const bucketsRef = accountRef.collection('buckets');
  const ledgerCollection = db.collection('creditLedger');

  let result: { ok: true; reused: boolean; ledgerIds: string[]; consumedFrom: string[] } = {
    ok: true,
    reused: false,
    ledgerIds: [],
    consumedFrom: [],
  };

  await db.runTransaction(async tx => {
    const idempotencySnap = await tx.get(idempotencyRef);
    if (idempotencySnap.exists) {
      const data = idempotencySnap.data() || {};
      if (data.requestFingerprint !== requestFingerprint) {
        throw new Error('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD');
      }
      result = {
        ok: true,
        reused: true,
        ledgerIds: Array.isArray(data.ledgerIds) ? data.ledgerIds : [],
        consumedFrom: Array.isArray(data.consumedFrom) ? data.consumedFrom : [],
      };
      return;
    }

    const bucketsSnap = await tx.get(
      bucketsRef.where('remaining', '>', 0)
    );

    const eligible = bucketsSnap.docs
      .map(doc => ({ id: doc.id, ref: doc.ref, data: doc.data() as CreditBucket }))
      .filter(({ data }) => {
        const exp = convertToDateOrNull(data.expiresAt);
        return !exp || exp.getTime() > now.getTime();
      });

    eligible.sort((a, b) => {
      const aIsIncluded = isIncludedBucket(a.data.type);
      const bIsIncluded = isIncludedBucket(b.data.type);
      if (aIsIncluded !== bIsIncluded) return aIsIncluded ? -1 : 1;
      const aExp = convertToDateOrNull(a.data.expiresAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bExp = convertToDateOrNull(b.data.expiresAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return aExp - bExp;
    });

    let needed = 1;
    const selection: ConsumeSelection[] = [];
    for (const bucket of eligible) {
      if (needed <= 0) break;
      const available = Number(bucket.data.remaining || 0);
      if (available <= 0) continue;
      const used = Math.min(available, needed);
      selection.push({
        bucketRefPath: bucket.ref.path,
        amount: used,
        bucketType: bucket.data.type,
        bucketExpiresAt: convertToDateOrNull(bucket.data.expiresAt),
      });
      needed -= used;
    }

    if (needed > 0) {
      throw new Error('INSUFFICIENT_CREDITS');
    }

    const ledgerIds: string[] = [];
    const consumedFrom: string[] = [];
    let includedDelta = 0;
    let topupDelta = 0;

    for (const consume of selection) {
      const bucketRef = db.doc(consume.bucketRefPath);
      tx.update(bucketRef, {
        remaining: FieldValue.increment(-consume.amount),
      });

      if (consume.bucketType === 'TOPUP') topupDelta -= consume.amount;
      else includedDelta -= consume.amount;

      const ledgerRef = ledgerCollection.doc();
      ledgerIds.push(ledgerRef.id);
      consumedFrom.push(consume.bucketRefPath);
      tx.set(ledgerRef, {
        userId: params.userId,
        actionType: params.actionType,
        direction: 'DEBIT',
        amount: consume.amount,
        bucketId: consume.bucketRefPath.split('/').pop(),
        idempotencyKeyHash,
        requestFingerprint,
        relatedEntity: params.context.relatedEntity || null,
        createdAt: nowTs,
        actor: params.context.actor,
      });
    }

    tx.set(
      accountRef,
      {
        userId: params.userId,
        includedAvailable: FieldValue.increment(includedDelta),
        topupAvailable: FieldValue.increment(topupDelta),
        updatedAt: nowTs,
      },
      { merge: true }
    );
    tx.set(
      userRef,
      {
        listingCredits: FieldValue.increment(-1),
      },
      { merge: true }
    );

    if (params.applyMutation) {
      await params.applyMutation(tx, { ledgerIds });
    }

    const idempotencyExpiry = new Date(now);
    idempotencyExpiry.setUTCDate(idempotencyExpiry.getUTCDate() + IDEMPOTENCY_WINDOW_DAYS);
    tx.set(idempotencyRef, {
      userId: params.userId,
      keyHash: idempotencyKeyHash,
      actionType: params.actionType,
      requestFingerprint,
      status: 'completed',
      ledgerIds,
      consumedFrom,
      createdAt: nowTs,
      expiresAt: Timestamp.fromDate(idempotencyExpiry),
    });

    result = { ok: true, reused: false, ledgerIds, consumedFrom };
  });

  return result;
}

/**
 * Restores previously reserved credit for failed downstream work (e.g., AI processing failure).
 * Safe to call multiple times; once rolled back, repeated calls no-op.
 * Throws IDEMPOTENCY_NOT_FOUND when no reservation exists for the supplied idempotency key.
 */
export async function rollbackReservedCredit(params: {
  userId: string;
  idempotencyKey: string;
  requestPayload: Record<string, unknown>;
  relatedEntity?: { type: 'property' | 'aiJob' | 'subscription' | 'webhook'; id: string };
  actor: 'system' | 'user' | 'admin' | 'webhook';
}) {
  const db = getAdminFirestore();
  const idempotencyKeyHash = hash(params.idempotencyKey.trim());
  const idempotencyRef = db.collection('idempotencyKeys').doc(`${params.userId}_${idempotencyKeyHash}`);
  const accountRef = db.collection('creditAccounts').doc(params.userId);
  const userRef = db.collection('users').doc(params.userId);
  const ledgerCollection = db.collection('creditLedger');
  const nowTs = Timestamp.now();

  await db.runTransaction(async tx => {
    const idempotencySnap = await tx.get(idempotencyRef);
    if (!idempotencySnap.exists) {
      throw new Error('IDEMPOTENCY_NOT_FOUND');
    }
    const data = idempotencySnap.data() || {};
    if (data.status === 'rolled_back') return;
    const consumedFrom: string[] = Array.isArray(data.consumedFrom) ? data.consumedFrom : [];
    if (!consumedFrom.length) return;

    let includedDelta = 0;
    let topupDelta = 0;

    for (const bucketPath of consumedFrom) {
      const bucketRef = db.doc(bucketPath);
      const bucketSnap = await tx.get(bucketRef);
      if (!bucketSnap.exists) continue;
      const bucket = bucketSnap.data() as CreditBucket;
      tx.update(bucketRef, { remaining: FieldValue.increment(1) });
      if (bucket.type === 'TOPUP') topupDelta += 1;
      else includedDelta += 1;

      const rollbackRef = ledgerCollection.doc();
      tx.set(rollbackRef, {
        userId: params.userId,
        actionType: 'ROLLBACK',
        direction: 'CREDIT',
        amount: 1,
        bucketId: bucketRef.id,
        idempotencyKeyHash,
        requestFingerprint: hash(stableStringify(params.requestPayload)),
        relatedEntity: params.relatedEntity || null,
        createdAt: nowTs,
        actor: params.actor,
      });
    }

    tx.set(
      accountRef,
      {
        includedAvailable: FieldValue.increment(includedDelta),
        topupAvailable: FieldValue.increment(topupDelta),
        updatedAt: nowTs,
      },
      { merge: true }
    );
    tx.set(
      userRef,
      {
        listingCredits: FieldValue.increment(1),
      },
      { merge: true }
    );
    tx.set(idempotencyRef, { status: 'rolled_back', rolledBackAt: nowTs }, { merge: true });
  });
}

/**
 * Scheduled monthly reset worker.
 * Burns unspent subscription-included credits, grants fresh monthly allowance,
 * and advances the next reset anchor. Top-up buckets are never burned.
 */
export async function refreshMonthlySubscriptionCredits(now = new Date()) {
  const db = getAdminFirestore();
  await ensureDefaultBillingPlans();
  const dueUsersSnap = await db
    .collection('users')
    .where('billing.subscriptionStatus', '==', 'active')
    .where('billing.nextResetAt', '<=', Timestamp.fromDate(now))
    .get();

  let processed = 0;
  for (const userDoc of dueUsersSnap.docs) {
    const userId = userDoc.id;
    const billing = (userDoc.data().billing || {}) as UserBillingState;
    const planId = (billing.planId || 'free') as BillingPlanId;
    if (planId === 'free') continue;
    const planSnap = await db.collection('billingPlans').doc(planId).get();
    const plan = (planSnap.data() || DEFAULT_PLANS[planId]) as BillingPlan;
    const grantAmount = Number(plan.monthlyIncludedCredits || 0);
    if (grantAmount <= 0) continue;

    const accountRef = db.collection('creditAccounts').doc(userId);
    const bucketsRef = accountRef.collection('buckets');
    await db.runTransaction(async tx => {
      const activeMonthlyBuckets = await tx.get(
        bucketsRef.where('type', '==', 'SUBSCRIPTION_MONTHLY').where('remaining', '>', 0)
      );
      let burnAmount = 0;
      activeMonthlyBuckets.docs.forEach(doc => {
        const remaining = Number(doc.data().remaining || 0);
        if (remaining <= 0) return;
        burnAmount += remaining;
        tx.update(doc.ref, { remaining: 0 });
      });

      if (burnAmount > 0) {
        const burnLedgerRef = db.collection('creditLedger').doc();
        tx.set(burnLedgerRef, {
          userId,
          actionType: 'MONTHLY_BURN',
          direction: 'BURN',
          amount: burnAmount,
          createdAt: Timestamp.fromDate(now),
          actor: 'system',
        });
      }

      const periodStart = Timestamp.fromDate(now);
      const periodEnd = Timestamp.fromDate(nextMonthAnchor(now, billing.billingAnchorDay));
      const bucketRef = bucketsRef.doc(`sub-${periodStart.toMillis()}`);
      tx.set(bucketRef, {
        type: 'SUBSCRIPTION_MONTHLY',
        sourceRef: `subscription:${billing.lemonSubscriptionId || 'internal'}`,
        granted: grantAmount,
        remaining: grantAmount,
        expiresAt: periodEnd,
        periodStart,
        periodEnd,
        createdAt: periodStart,
      } as CreditBucket);

      const grantLedgerRef = db.collection('creditLedger').doc();
      tx.set(grantLedgerRef, {
        userId,
        actionType: 'MONTHLY_GRANT',
        direction: 'CREDIT',
        amount: grantAmount,
        bucketId: bucketRef.id,
        createdAt: periodStart,
        actor: 'system',
      });

      tx.set(
        accountRef,
        {
          userId,
          includedAvailable: grantAmount,
          updatedAt: periodStart,
        },
        { merge: true }
      );
      tx.set(
        userDoc.ref,
        {
          billing: {
            ...billing,
            nextResetAt: periodEnd,
            schemaVersion: 1,
          } as UserBillingState,
          listingCredits: FieldValue.increment(grantAmount - burnAmount),
        },
        { merge: true }
      );
    });
    processed += 1;
  }

  return { processed };
}

export async function listBillingPlans() {
  const db = getAdminFirestore();
  await ensureDefaultBillingPlans();
  const snap = await db.collection('billingPlans').orderBy('priceCents', 'asc').get();
  return snap.docs.map(doc => ({ id: doc.id, ...(doc.data() as BillingPlan) }));
}

export async function upsertBillingPlan(params: {
  planId: BillingPlanId | string;
  name: string;
  durationMonths: number;
  monthlyIncludedCredits: number;
  priceCents: number;
  currency: 'USD';
  lemonVariantId: string;
  active: boolean;
  updatedBy: string;
}) {
  const db = getAdminFirestore();
  const now = Timestamp.now();
  const planRef = db.collection('billingPlans').doc(params.planId);
  const versionRef = planRef.collection('planVersions').doc();
  await db.runTransaction(async tx => {
    tx.set(
      planRef,
      {
        name: params.name,
        durationMonths: params.durationMonths,
        monthlyIncludedCredits: params.monthlyIncludedCredits,
        priceCents: params.priceCents,
        currency: params.currency,
        lemonVariantId: params.lemonVariantId,
        active: params.active,
        updatedAt: now,
        updatedBy: params.updatedBy,
      } as BillingPlan,
      { merge: true }
    );
    tx.set(versionRef, {
      ...params,
      createdAt: now,
    });
  });
}

export async function grantTopupCredits(params: { userId: string; sourceRef: string; amount: number; actor: string }) {
  const db = getAdminFirestore();
  const accountRef = db.collection('creditAccounts').doc(params.userId);
  const userRef = db.collection('users').doc(params.userId);
  const bucketRef = accountRef.collection('buckets').doc(`topup-${Date.now()}-${hash(params.sourceRef).slice(0, 8)}`);
  const now = Timestamp.now();

  await db.runTransaction(async tx => {
    tx.set(
      bucketRef,
      {
        type: 'TOPUP',
        sourceRef: params.sourceRef,
        granted: params.amount,
        remaining: params.amount,
        expiresAt: null,
        createdAt: now,
      } as CreditBucket,
      { merge: true }
    );
    tx.set(
      accountRef,
      {
        userId: params.userId,
        topupAvailable: FieldValue.increment(params.amount),
        updatedAt: now,
      },
      { merge: true }
    );
    tx.set(
      userRef,
      {
        listingCredits: FieldValue.increment(params.amount),
      },
      { merge: true }
    );
    const ledgerRef = db.collection('creditLedger').doc();
    tx.set(ledgerRef, {
      userId: params.userId,
      actionType: 'TOPUP_PURCHASE',
      direction: 'CREDIT',
      amount: params.amount,
      bucketId: bucketRef.id,
      createdAt: now,
      actor: params.actor,
    });
  });
}

export function computeWebhookSignature(rawBody: string, secret: string) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function secureCompareSignature(expectedHex: string, providedHex: string) {
  const expected = Buffer.from(expectedHex, 'hex');
  const provided = Buffer.from(providedHex, 'hex');
  if (!expected.length || expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

export async function markWebhookProcessed(params: {
  eventId: string;
  eventName: string;
  signatureValid: boolean;
  payloadHash: string;
}) {
  const db = getAdminFirestore();
  const eventRef = db.collection('webhookEvents').doc(params.eventId);
  const eventSnap = await eventRef.get();
  if (eventSnap.exists) return false;
  await eventRef.set({
    provider: 'lemon_squeezy',
    eventName: params.eventName,
    processedAt: Timestamp.now(),
    signatureValid: params.signatureValid,
    payloadHash: params.payloadHash,
  });
  return true;
}

export async function setUserSubscriptionState(params: {
  userId: string;
  planId: BillingPlanId;
  subscriptionStatus: UserBillingState['subscriptionStatus'];
  lemonCustomerId?: string;
  lemonSubscriptionId?: string;
  billingAnchorDay?: number;
  nextResetAt?: Date;
}) {
  const db = getAdminFirestore();
  const userRef = db.collection('users').doc(params.userId);
  await userRef.set(
    {
      billing: {
        planId: params.planId,
        subscriptionStatus: params.subscriptionStatus,
        lemonCustomerId: params.lemonCustomerId || null,
        lemonSubscriptionId: params.lemonSubscriptionId || null,
        billingAnchorDay: params.billingAnchorDay || null,
        nextResetAt: params.nextResetAt ? Timestamp.fromDate(params.nextResetAt) : null,
        schemaVersion: 1,
      },
    },
    { merge: true }
  );
}
