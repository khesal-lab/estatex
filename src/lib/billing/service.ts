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
const DEFAULT_LEMON_CHECKOUT_DOMAIN = 'checkout.lemonsqueezy.com';
const LEMON_CHECKOUT_OPTIONS = {
  embed: true,
} as const;
type LemonCheckoutRequest = {
  data: {
    type: 'checkouts';
    attributes: {
      checkout_data: {
        custom: { user_id: string };
        email?: string;
      };
      checkout_options?: {
        embed?: boolean;
      };
    };
    relationships: {
      variant: { data: { type: 'variants'; id: string } };
      store?: { data: { type: 'stores'; id: string } };
    };
  };
};

type LemonCheckoutResponse = {
  data?: {
    attributes?: {
      url?: string;
    };
  };
};

type LemonSubscriptionCancelRequest = {
  data: {
    type: 'subscriptions';
    id: string;
    attributes: {
      cancelled: boolean;
    };
  };
};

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

function resolveCheckoutBaseUrl(): string {
  const configured = String(process.env.LEMON_SQUEEZY_CHECKOUT_DOMAIN || '').trim();
  const candidate = configured || DEFAULT_LEMON_CHECKOUT_DOMAIN;
  try {
    const normalized = candidate.includes('://') ? candidate : `https://${candidate}`;
    const url = new URL(normalized);
    if (url.protocol !== 'https:') return `https://${DEFAULT_LEMON_CHECKOUT_DOMAIN}`;
    return url.origin;
  } catch {
    return `https://${DEFAULT_LEMON_CHECKOUT_DOMAIN}`;
  }
}

function buildCheckoutUrl(variantId: string, userId?: string, email?: string | null): string {
  const base = resolveCheckoutBaseUrl();
  const url = new URL(`/buy/${encodeURIComponent(variantId)}`, base);
  url.searchParams.set('checkout[embed]', LEMON_CHECKOUT_OPTIONS.embed ? '1' : '0');
  if (userId) url.searchParams.set('checkout[custom][user_id]', userId);
  if (email) url.searchParams.set('checkout[email]', email);
  return url.toString();
}

/**
 * Ensures basic plans exist in DB only if the collection is empty.
 */
export async function ensureDefaultBillingPlans() {
  const db = getAdminFirestore();
  const snap = await db.collection('billingPlans').limit(1).get();
  
  if (!snap.empty) return;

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
      legacyBalanceSyncedAt: nowTs,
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

export async function ensureCreditAccountForUser(userId: string) {
  const db = getAdminFirestore();
  const userRef = db.collection('users').doc(userId);
  const accountRef = db.collection('creditAccounts').doc(userId);
  const bucketsRef = accountRef.collection('buckets');
  const nowDate = new Date();
  const now = Timestamp.fromDate(nowDate);

  await db.runTransaction(async tx => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw new Error('USER_NOT_FOUND');

    const accountSnap = await tx.get(accountRef);
    if (accountSnap.data()?.legacyBalanceSyncedAt) return;

    const bucketsSnap = await tx.get(bucketsRef.where('remaining', '>', 0));
    const anyBucketSnap = await tx.get(bucketsRef.limit(1));
    const activeBuckets = bucketsSnap.docs
      .map(doc => ({ ref: doc.ref, data: doc.data() as CreditBucket }))
      .filter(({ data }) => {
        const expiry = convertToDateOrNull(data.expiresAt);
        return !expiry || expiry.getTime() > nowDate.getTime();
      });
    let includedAvailable = 0;
    let topupAvailable = 0;

    for (const bucket of activeBuckets) {
      if (bucket.data.type === 'TOPUP') topupAvailable += Number(bucket.data.remaining || 0);
      else includedAvailable += Number(bucket.data.remaining || 0);
    }

    const userData = userSnap.data() || {};
    const hasLegacyCredits = userData.listingCredits !== undefined && userData.listingCredits !== null;
    const legacyCredits = Number(userData.listingCredits || 0);
    const legacyTarget = Number.isSafeInteger(legacyCredits) && legacyCredits >= 0
      ? legacyCredits
      : includedAvailable + topupAvailable;

    if (anyBucketSnap.empty) {
      if (legacyTarget > 0) {
        const bucketRef = bucketsRef.doc('legacy-listing-credits');
        tx.set(bucketRef, {
          type: 'TOPUP',
          sourceRef: `legacy-user-balance:${userId}`,
          granted: legacyTarget,
          remaining: legacyTarget,
          expiresAt: null,
          createdAt: now,
        } as CreditBucket);
        tx.set(db.collection('creditLedger').doc(`legacy-migration-${hash(userId)}`), {
          userId,
          actionType: 'LEGACY_MIGRATION',
          direction: 'CREDIT',
          amount: legacyTarget,
          bucketId: bucketRef.id,
          createdAt: now,
          actor: 'system',
        });
        topupAvailable = legacyTarget;
      }
    } else if (hasLegacyCredits && Number.isSafeInteger(legacyCredits) && legacyCredits !== includedAvailable + topupAvailable) {
      let difference = legacyCredits - includedAvailable - topupAvailable;
      if (difference > 0) {
        const bucketRef = bucketsRef.doc(`legacy-reconcile-${hash(userId).slice(0, 20)}`);
        tx.set(bucketRef, {
          type: 'TOPUP',
          sourceRef: `legacy-balance-reconcile:${userId}`,
          granted: difference,
          remaining: difference,
          expiresAt: null,
          createdAt: now,
        } as CreditBucket);
        topupAvailable += difference;
        tx.set(db.collection('creditLedger').doc(), {
          userId,
          actionType: 'LEGACY_MIGRATION',
          direction: 'CREDIT',
          amount: difference,
          bucketId: bucketRef.id,
          createdAt: now,
          actor: 'system',
        });
      } else {
        difference = Math.abs(difference);
        const orderedBuckets = [...activeBuckets].sort((a, b) => {
          const aIsIncluded = isIncludedBucket(a.data.type);
          const bIsIncluded = isIncludedBucket(b.data.type);
          if (aIsIncluded !== bIsIncluded) return aIsIncluded ? -1 : 1;
          const aExpiry = convertToDateOrNull(a.data.expiresAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
          const bExpiry = convertToDateOrNull(b.data.expiresAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
          return aExpiry - bExpiry;
        });

        for (const bucket of orderedBuckets) {
          if (difference <= 0) break;
          const removed = Math.min(Number(bucket.data.remaining || 0), difference);
          if (removed <= 0) continue;
          tx.update(bucket.ref, { remaining: Number(bucket.data.remaining || 0) - removed });
          if (bucket.data.type === 'TOPUP') topupAvailable -= removed;
          else includedAvailable -= removed;
          difference -= removed;
          tx.set(db.collection('creditLedger').doc(), {
            userId,
            actionType: 'LEGACY_MIGRATION',
            direction: 'DEBIT',
            amount: removed,
            bucketId: bucket.ref.id,
            createdAt: now,
            actor: 'system',
          });
        }
      }
    }

    tx.set(accountRef, {
      userId,
      includedAvailable,
      topupAvailable,
      updatedAt: now,
      legacyBalanceSyncedAt: now,
    } as CreditAccount);
    tx.update(userRef, { listingCredits: includedAvailable + topupAvailable });
  });
}

/**
 * Atomically deducts one credit with idempotency enforcement.
 */
export async function checkAndDeductCredit(params: {
  userId: string;
  actionType: CreditActionType;
  context: DeductContext;
  applyMutation?: (tx: FirebaseFirestore.Transaction, meta: { ledgerIds: string[] }) => Promise<void> | void;
}) {
  const db = getAdminFirestore();
  await ensureCreditAccountForUser(params.userId);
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

export async function adjustUserCredits(params: {
  userId: string;
  amount: number;
  idempotencyKey: string;
  actor: string;
}) {
  if (!Number.isSafeInteger(params.amount) || params.amount === 0) {
    throw new Error('INVALID_CREDIT_ADJUSTMENT');
  }
  const idempotencyKey = params.idempotencyKey.trim();
  if (!idempotencyKey) throw new Error('INVALID_IDEMPOTENCY_KEY');

  const db = getAdminFirestore();
  await ensureCreditAccountForUser(params.userId);

  const userRef = db.collection('users').doc(params.userId);
  const accountRef = db.collection('creditAccounts').doc(params.userId);
  const bucketsRef = accountRef.collection('buckets');
  const idempotencyKeyHash = hash(`admin-credit:${idempotencyKey}`);
  const idempotencyRef = db
    .collection('idempotencyKeys')
    .doc(`${params.userId}_${idempotencyKeyHash}`);
  const requestFingerprint = hash(
    stableStringify({
      userId: params.userId,
      amount: params.amount,
      actor: params.actor,
    })
  );
  const nowDate = new Date();
  const now = Timestamp.fromDate(nowDate);
  let result: {
    reused: boolean;
    availableCredits: number;
    ledgerIds: string[];
  } = { reused: false, availableCredits: 0, ledgerIds: [] };

  await db.runTransaction(async tx => {
    const idempotencySnap = await tx.get(idempotencyRef);
    if (idempotencySnap.exists) {
      const existing = idempotencySnap.data() || {};
      if (existing.requestFingerprint !== requestFingerprint) {
        throw new Error('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD');
      }
      result = {
        reused: true,
        availableCredits: Number(existing.availableCredits || 0),
        ledgerIds: Array.isArray(existing.ledgerIds) ? existing.ledgerIds : [],
      };
      return;
    }

    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw new Error('USER_NOT_FOUND');
    const bucketsSnap = await tx.get(bucketsRef.where('remaining', '>', 0));
    const activeBuckets = bucketsSnap.docs
      .map(doc => ({ ref: doc.ref, data: doc.data() as CreditBucket }))
      .filter(({ data }) => {
        const expiry = convertToDateOrNull(data.expiresAt);
        return !expiry || expiry.getTime() > nowDate.getTime();
      });

    let includedAvailable = 0;
    let topupAvailable = 0;
    for (const bucket of activeBuckets) {
      if (bucket.data.type === 'TOPUP') topupAvailable += Number(bucket.data.remaining || 0);
      else includedAvailable += Number(bucket.data.remaining || 0);
    }

    const ledgerCollection = db.collection('creditLedger');
    const ledgerIds: string[] = [];
    let availableCredits = includedAvailable + topupAvailable;

    if (params.amount > 0) {
      const bucketRef = bucketsRef.doc(`admin-${hash(idempotencyKey).slice(0, 40)}`);
      tx.set(bucketRef, {
        type: 'TOPUP',
        sourceRef: `admin-adjustment:${idempotencyKey}`,
        granted: params.amount,
        remaining: params.amount,
        expiresAt: null,
        createdAt: now,
      } as CreditBucket);
      topupAvailable += params.amount;
      availableCredits += params.amount;

      const ledgerRef = ledgerCollection.doc();
      ledgerIds.push(ledgerRef.id);
      tx.set(ledgerRef, {
        userId: params.userId,
        actionType: 'ADMIN_ADJUSTMENT',
        direction: 'CREDIT',
        amount: params.amount,
        bucketId: bucketRef.id,
        idempotencyKeyHash,
        requestFingerprint,
        createdAt: now,
        actor: params.actor,
      });
    } else {
      let remainingToRemove = Math.abs(params.amount);
      if (remainingToRemove > availableCredits) {
        throw new Error('INSUFFICIENT_CREDITS');
      }

      const orderedBuckets = [...activeBuckets].sort((a, b) => {
        const aTopup = a.data.type === 'TOPUP';
        const bTopup = b.data.type === 'TOPUP';
        if (aTopup !== bTopup) return aTopup ? -1 : 1;
        const aExpiry = convertToDateOrNull(a.data.expiresAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const bExpiry = convertToDateOrNull(b.data.expiresAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        return aExpiry - bExpiry;
      });

      for (const bucket of orderedBuckets) {
        if (remainingToRemove <= 0) break;
        const bucketBalance = Number(bucket.data.remaining || 0);
        const removed = Math.min(bucketBalance, remainingToRemove);
        if (removed <= 0) continue;

        tx.update(bucket.ref, { remaining: bucketBalance - removed });
        if (bucket.data.type === 'TOPUP') topupAvailable -= removed;
        else includedAvailable -= removed;
        remainingToRemove -= removed;

        const ledgerRef = ledgerCollection.doc();
        ledgerIds.push(ledgerRef.id);
        tx.set(ledgerRef, {
          userId: params.userId,
          actionType: 'ADMIN_ADJUSTMENT',
          direction: 'DEBIT',
          amount: removed,
          bucketId: bucket.ref.id,
          idempotencyKeyHash,
          requestFingerprint,
          createdAt: now,
          actor: params.actor,
        });
      }

      availableCredits -= Math.abs(params.amount);
    }

    tx.set(
      accountRef,
      {
        userId: params.userId,
        includedAvailable,
        topupAvailable,
        updatedAt: now,
      } as CreditAccount,
      { merge: true }
    );
    tx.update(userRef, { listingCredits: availableCredits });

    tx.set(idempotencyRef, {
      userId: params.userId,
      keyHash: idempotencyKeyHash,
      actionType: 'ADMIN_ADJUSTMENT',
      requestFingerprint,
      status: 'completed',
      ledgerIds,
      availableCredits,
      createdAt: now,
    });

    result = { reused: false, availableCredits, ledgerIds };
  });

  return result;
}

/**
 * Scheduled monthly reset worker.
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
    
    const planSnap = await db.collection('billingPlans').doc(planId).get();
    const plan = (planSnap.data() || DEFAULT_PLANS[planId]) as BillingPlan;
    const grantAmount = Number(plan.monthlyIncludedCredits || 0);

    const accountRef = db.collection('creditAccounts').doc(userId);
    const bucketsRef = accountRef.collection('buckets');

    await db.runTransaction(async tx => {
      const activeMonthlyBuckets = await tx.get(
        bucketsRef.where('type', '==', 'SUBSCRIPTION_MONTHLY').where('remaining', '>', 0)
      );
      let burnAmount = 0;
      activeMonthlyBuckets.docs.forEach(doc => {
        burnAmount += Number(doc.data().remaining || 0);
        tx.update(doc.ref, { remaining: 0 });
      });

      const periodStart = Timestamp.fromDate(now);
      const periodEnd = Timestamp.fromDate(nextMonthAnchor(now, billing.billingAnchorDay));
      const bucketRef = bucketsRef.doc(`sub-${periodStart.toMillis()}`);
      
      tx.set(bucketRef, {
        type: 'SUBSCRIPTION_MONTHLY',
        sourceRef: `subscription:${billing.lemonSubscriptionId || 'cron'}`,
        granted: grantAmount,
        remaining: grantAmount,
        expiresAt: periodEnd,
        periodStart,
        periodEnd,
        createdAt: periodStart,
      } as CreditBucket);

      if (burnAmount > 0) {
        tx.set(db.collection('creditLedger').doc(), {
          userId, actionType: 'MONTHLY_BURN', direction: 'BURN', amount: burnAmount, createdAt: periodStart, actor: 'system'
        });
      }
      tx.set(db.collection('creditLedger').doc(), {
        userId, actionType: 'MONTHLY_GRANT', direction: 'CREDIT', amount: grantAmount, bucketId: bucketRef.id, createdAt: periodStart, actor: 'system'
      });

      const accountSnap = await tx.get(accountRef);
      const accData = (accountSnap.data() || { topupAvailable: 0 }) as CreditAccount;
      
      tx.set(accountRef, { 
        includedAvailable: grantAmount, 
        updatedAt: periodStart 
      }, { merge: true });

      tx.update(userDoc.ref, {
        'billing.nextResetAt': periodEnd,
        'listingCredits': (accData.topupAvailable || 0) + grantAmount
      });
    });
    processed += 1;
  }

  return { processed };
}

/**
 * Returns a list of billing plans with computed checkout URLs.
 */
export async function listBillingPlans() {
  const db = getAdminFirestore();
  await ensureDefaultBillingPlans();
  const snap = await db.collection('billingPlans').orderBy('priceCents', 'asc').get();
  
  return snap.docs.map(doc => {
    const data = doc.data() as BillingPlan;
    const checkoutUrl = data.lemonVariantId 
      ? buildCheckoutUrl(data.lemonVariantId)
      : null;
      
    return { 
      id: doc.id, 
      ...data,
      checkoutUrl 
    };
  });
}

export async function createCheckoutForPlan(params: {
  planId: string;
  userId: string;
  email?: string;
}) {
  const db = getAdminFirestore();
  await ensureDefaultBillingPlans();

  const planSnap = await db.collection('billingPlans').doc(params.planId).get();
  if (!planSnap.exists) {
    throw new Error('PLAN_NOT_FOUND');
  }

  const plan = planSnap.data() as BillingPlan;
  if (!plan.active) {
    throw new Error('PLAN_INACTIVE');
  }
  if (!plan.lemonVariantId) {
    throw new Error('PLAN_NOT_CONFIGURED');
  }
  if (plan.priceCents <= 0) {
    throw new Error('PLAN_IS_FREE');
  }

  const apiKey = String(process.env.LEMON_SQUEEZY_API_KEY || '').trim();
  const storeId = String(process.env.LEMON_SQUEEZY_STORE_ID || '').trim();

  if (!apiKey) {
    return {
      url: buildCheckoutUrl(plan.lemonVariantId, params.userId, params.email),
      provider: 'url_fallback' as const,
    };
  }

  const body: LemonCheckoutRequest = {
    data: {
      type: 'checkouts',
      attributes: {
        checkout_data: {
          custom: { user_id: params.userId },
          ...(params.email ? { email: params.email } : {}),
        },
        checkout_options: { ...LEMON_CHECKOUT_OPTIONS },
      },
      relationships: {
        variant: { data: { type: 'variants', id: String(plan.lemonVariantId) } },
        ...(storeId ? { store: { data: { type: 'stores', id: storeId } } } : {}),
      },
    },
  };

  const response = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/vnd.api+json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const responseText = await response.text();
  let payload: LemonCheckoutResponse | null = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      payload = null;
    }
  }
  const checkoutUrl = payload?.data?.attributes?.url;

  if (!response.ok || !checkoutUrl) {
    throw new Error(`CHECKOUT_CREATE_FAILED_${response.status}`);
  }

  return { url: String(checkoutUrl), provider: 'api' as const };
}

async function cancelLemonSubscription(subscriptionId: string) {
  const apiKey = String(process.env.LEMON_SQUEEZY_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('LEMON_API_KEY_MISSING');
  }

  const body: LemonSubscriptionCancelRequest = {
    data: {
      type: 'subscriptions',
      id: String(subscriptionId),
      attributes: {
        cancelled: true,
      },
    },
  };

  const response = await fetch(`https://api.lemonsqueezy.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/vnd.api+json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`SUBSCRIPTION_CANCEL_FAILED_${response.status}`);
  }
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

/**
 * Grants Top-up credits.
 */
export async function grantTopupCredits(params: { userId: string; sourceRef: string; amount: number; actor: string }) {
  const db = getAdminFirestore();
  await ensureCreditAccountForUser(params.userId);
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

/**
 * Enhanced lifecycle sync for User Subscriptions.
 */
export async function setUserSubscriptionState(params: {
  userId: string;
  planId: BillingPlanId;
  subscriptionStatus: UserBillingState['subscriptionStatus'];
  lemonCustomerId?: string;
  lemonSubscriptionId?: string;
  billingAnchorDay?: number;
  nextResetAt?: Date;
  forceImmediateGrant?: boolean;
}) {
  const db = getAdminFirestore();
  const userRef = db.collection('users').doc(params.userId);
  const accountRef = db.collection('creditAccounts').doc(params.userId);
  const bucketsRef = accountRef.collection('buckets');
  const now = new Date();
  const nowTs = Timestamp.fromDate(now);

  await db.runTransaction(async tx => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) return;
    const userData = userSnap.data() || {};
    const oldBilling = (userData.billing || {}) as UserBillingState;
    
    const shouldGrant = params.forceImmediateGrant || 
                        (params.subscriptionStatus === 'active' && 
                         (oldBilling.subscriptionStatus !== 'active' || oldBilling.planId !== params.planId));

    if (shouldGrant) {
      const planSnap = await tx.get(db.collection('billingPlans').doc(params.planId));
      const plan = (planSnap.data() || DEFAULT_PLANS[params.planId]) as BillingPlan;
      const grantAmount = Number(plan.monthlyIncludedCredits || 0);

      const oldMonthlyBuckets = await tx.get(
        bucketsRef.where('type', '==', 'SUBSCRIPTION_MONTHLY').where('remaining', '>', 0)
      );
      oldMonthlyBuckets.docs.forEach(doc => tx.update(doc.ref, { remaining: 0 }));

      const bucketRef = bucketsRef.doc(`sub-init-${now.getTime()}`);
      const periodEnd = params.nextResetAt ? Timestamp.fromDate(params.nextResetAt) : Timestamp.fromDate(nextMonthAnchor(now, params.billingAnchorDay));
      
      tx.set(bucketRef, {
        type: 'SUBSCRIPTION_MONTHLY',
        sourceRef: `subscription:${params.lemonSubscriptionId || 'init'}`,
        granted: grantAmount,
        remaining: grantAmount,
        expiresAt: periodEnd,
        createdAt: nowTs,
      } as CreditBucket);

      const accountSnap = await tx.get(accountRef);
      const accData = (accountSnap.data() || { topupAvailable: 0 }) as CreditAccount;
      
      tx.set(accountRef, { 
        includedAvailable: grantAmount, 
        updatedAt: nowTs 
      }, { merge: true });

      tx.update(userRef, {
        listingCredits: (accData.topupAvailable || 0) + grantAmount
      });
    }

    tx.update(userRef, {
      'billing.planId': params.planId,
      'billing.subscriptionStatus': params.subscriptionStatus,
      'billing.lemonCustomerId': params.lemonCustomerId || oldBilling.lemonCustomerId || null,
      'billing.lemonSubscriptionId': params.lemonSubscriptionId || oldBilling.lemonSubscriptionId || null,
      'billing.billingAnchorDay': params.billingAnchorDay || oldBilling.billingAnchorDay || now.getUTCDate(),
      'billing.nextResetAt': params.nextResetAt ? Timestamp.fromDate(params.nextResetAt) : (oldBilling.nextResetAt || nowTs),
      'billing.schemaVersion': 1,
    });
  });
}

export async function cancelUserSubscription(params: {
  userId: string;
}) {
  const db = getAdminFirestore();
  const userRef = db.collection('users').doc(params.userId);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new Error('USER_NOT_FOUND');
  }

  const userData = userSnap.data() || {};
  const billing = (userData.billing || {}) as UserBillingState;
  const subscriptionId = String(billing.lemonSubscriptionId || '').trim();

  if (!subscriptionId) {
    throw new Error('SUBSCRIPTION_NOT_FOUND');
  }

  if (billing.subscriptionStatus === 'canceled' || billing.subscriptionStatus === 'expired') {
    return { alreadyCanceled: true };
  }

  await cancelLemonSubscription(subscriptionId);

  await setUserSubscriptionState({
    userId: params.userId,
    planId: (billing.planId || 'free') as BillingPlanId,
    subscriptionStatus: 'canceled',
    lemonCustomerId: billing.lemonCustomerId,
    lemonSubscriptionId: subscriptionId,
    billingAnchorDay: billing.billingAnchorDay,
    nextResetAt: convertToDateOrNull(billing.nextResetAt) || undefined,
  });

  return { alreadyCanceled: false };
}