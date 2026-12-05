import { Timestamp } from 'firebase-admin/firestore';

export type BillingPlanId = 'free' | 'starter' | 'pro';
export type SubscriptionStatus = 'none' | 'trialing' | 'active' | 'past_due' | 'canceled' | 'expired';
export type CreditBucketType = 'FREE_TRIAL' | 'SUBSCRIPTION_MONTHLY' | 'TOPUP';
export type CreditActionType =
  | 'LISTING_CREATE'
  | 'LISTING_RENEW'
  | 'AI_EDIT'
  | 'MONTHLY_GRANT'
  | 'MONTHLY_BURN'
  | 'TOPUP_PURCHASE'
  | 'ADMIN_ADJUSTMENT'
  | 'LEGACY_MIGRATION'
  | 'ROLLBACK';
export type LedgerDirection = 'DEBIT' | 'CREDIT' | 'BURN';

export type UserBillingState = {
  planId: BillingPlanId;
  subscriptionStatus: SubscriptionStatus;
  lemonCustomerId?: string;
  lemonSubscriptionId?: string;
  billingAnchorDay?: number;
  nextResetAt?: Timestamp;
  trialEndsAt?: Timestamp;
  schemaVersion?: number;
};

export type CreditBucket = {
  type: CreditBucketType;
  sourceRef: string;
  granted: number;
  remaining: number;
  expiresAt: Timestamp | null;
  periodStart?: Timestamp;
  periodEnd?: Timestamp;
  createdAt: Timestamp;
};

export type CreditAccount = {
  userId: string;
  includedAvailable: number;
  topupAvailable: number;
  updatedAt: Timestamp;
  legacyBalanceSyncedAt?: Timestamp;
};

export type BillingPlan = {
  name: string;
  durationMonths: number;
  monthlyIncludedCredits: number;
  priceCents: number;
  currency: 'USD';
  lemonVariantId: string;
  active: boolean;
  updatedAt: Timestamp;
  updatedBy: string;
};

export type DeductContext = {
  idempotencyKey: string;
  requestPayload: Record<string, unknown>;
  relatedEntity?: { type: 'property' | 'aiJob' | 'subscription' | 'webhook'; id: string };
  actor: 'system' | 'user' | 'admin' | 'webhook';
};
