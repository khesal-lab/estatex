import crypto from 'crypto';
import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { Timestamp } from 'firebase-admin/firestore';
import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { expertPropertyAnalysis } from '@/ai/flows/expert-property-analysis';
import { adjustUserCredits, checkAndDeductCredit } from '@/lib/billing/service';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { R2, R2_BUCKET_NAME, R2_PUBLIC_URL } from '@/lib/r2';
import { buildWhatsAppPropertyData } from '@/lib/whatsapp-intake';
import { getLinkedWhatsAppUser, syncWhatsAppWhitelist } from '@/lib/whatsapp-whitelist';
import {
  digitsOnlyPhone,
  isFreshIngestTimestamp,
  normalizeWhatsAppPhone,
  signIngestRequest,
  verifyIngestSignature,
} from '@/lib/whatsapp-ingest-auth';

export const runtime = 'nodejs';

const MAX_MEDIA_COUNT = 15;
const MAX_MEDIA_FILE_BYTES = 8 * 1024 * 1024;
const MAX_MEDIA_TOTAL_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

type MediaManifestItem = {
  sha256: string;
  size: number;
  contentType: string;
};

class IngestError extends Error {
  constructor(
    public code: string,
    public status: number,
    message = code
  ) {
    super(message);
  }
}

function errorResponse(error: unknown) {
  if (error instanceof IngestError) {
    return NextResponse.json(
      { ok: false, code: error.code, error: error.message },
      { status: error.status }
    );
  }

  if (error instanceof Error) {
    const statusByCode: Record<string, number> = {
      INSUFFICIENT_CREDITS: 402,
      USER_NOT_FOUND: 404,
      IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD: 409,
      INVALID_CREDIT_ADJUSTMENT: 400,
      INVALID_IDEMPOTENCY_KEY: 400,
      INVALID_PHONE: 400,
      AGENT_NOT_WHITELISTED: 403,
      WHATSAPP_ACCOUNT_NOT_LINKED: 403,
      WHATSAPP_PHONE_ALREADY_LINKED: 409,
      WHITELIST_SYNC_ID_REUSED: 409,
      USER_ALREADY_HAS_ACTIVE_WHATSAPP: 409,
    };
    const status = statusByCode[error.message] || 500;
    return NextResponse.json(
      { ok: false, code: error.message, error: error.message },
      { status }
    );
  }

  console.error('[whatsapp-ingest] Unexpected request failure:', error);
  return NextResponse.json(
    { ok: false, code: 'INTERNAL_ERROR', error: 'Request could not be completed.' },
    { status: 500 }
  );
}

function verifyRequest(
  request: NextRequest,
  method: 'POST' | 'DELETE',
  payload: unknown
) {
  const secret = process.env.MAKANX_INGEST_SECRET;
  if (!secret || secret.length < 32) {
    throw new IngestError('INGEST_SECRET_NOT_CONFIGURED', 500);
  }

  const timestamp = request.headers.get('x-timestamp') || '';
  const providedSignature = request.headers.get('x-signature') || '';
  if (!isFreshIngestTimestamp(timestamp)) {
    throw new IngestError('INVALID_OR_EXPIRED_TIMESTAMP', 401);
  }

  const expectedSignature = signIngestRequest(secret, method, timestamp, payload);
  if (!verifyIngestSignature(expectedSignature, providedSignature)) {
    throw new IngestError('INVALID_SIGNATURE', 401);
  }
}

function parseManifest(value: string): MediaManifestItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new IngestError('INVALID_MEDIA_MANIFEST', 400);
  }

  if (!Array.isArray(parsed) || parsed.length > MAX_MEDIA_COUNT) {
    throw new IngestError('INVALID_MEDIA_MANIFEST', 400);
  }

  return parsed.map(item => {
    if (
      !item ||
      typeof item.sha256 !== 'string' ||
      !/^[a-f\d]{64}$/i.test(item.sha256) ||
      !Number.isSafeInteger(item.size) ||
      item.size <= 0 ||
      typeof item.contentType !== 'string' ||
      !ALLOWED_IMAGE_TYPES.has(item.contentType.toLowerCase())
    ) {
      throw new IngestError('INVALID_MEDIA_MANIFEST', 400);
    }

    return {
      sha256: item.sha256.toLowerCase(),
      size: item.size,
      contentType: item.contentType.toLowerCase(),
    };
  });
}

function detectImageType(buffer: Buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buffer.subarray(0, 6).toString('ascii').match(/^GIF8[79]a$/)) {
    return 'image/gif';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return '';
}

function extensionForImageType(contentType: string) {
  switch (contentType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    default:
      throw new IngestError('UNSUPPORTED_MEDIA_TYPE', 415);
  }
}

function hash(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function makeListingUrl(request: NextRequest, propertyId: string) {
  return new URL(`/property/${propertyId}`, request.nextUrl.origin).toString();
}

async function postWhitelistSync(request: NextRequest, body: Record<string, unknown>) {
  const phone = typeof body.phone === 'string' ? body.phone : '';
  const active = body.active;
  const contactNameValue = typeof body.contactName === 'string' ? body.contactName : '';
  const syncId = typeof body.syncId === 'string' ? body.syncId : '';
  if (
    !phone
    || typeof active !== 'boolean'
    || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(syncId)
  ) {
    throw new IngestError('INVALID_WHITELIST_UPDATE', 400);
  }

  const payload = { operation: 'whitelist', phone, active, contactName: contactNameValue, syncId };
  verifyRequest(request, 'POST', payload);
  const result = await syncWhatsAppWhitelist({
    phone,
    active,
    contactName: contactNameValue.trim(),
    syncId,
  });
  return NextResponse.json({ ok: true, ...result });
}

async function postCreditAdjustment(request: NextRequest, body: Record<string, unknown>) {
  const phoneValue = typeof body.phone === 'string' ? body.phone : '';
  const amount = body.amount;
  const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
  if (!messageId || typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount === 0) {
    throw new IngestError('INVALID_CREDIT_ADJUSTMENT', 400);
  }

  const phone = normalizeWhatsAppPhone(phoneValue);
  const payload = { operation: 'credit', phone: phoneValue, amount, messageId };
  verifyRequest(request, 'POST', payload);

  const { userDoc } = await getLinkedWhatsAppUser(phone);
  const adjustment = await adjustUserCredits({
    userId: userDoc.id,
    amount: amount as number,
    idempotencyKey: `whatsapp-credit:${digitsOnlyPhone(phone)}:${messageId}`,
    actor: 'whatsapp_admin',
  });

  return NextResponse.json({
    ok: true,
    reused: adjustment.reused,
    amount,
    availableCredits: adjustment.availableCredits,
  });
}

async function uploadImage(buffer: Buffer, contentType: string) {
  if (!R2_BUCKET_NAME || !R2_PUBLIC_URL) {
    throw new IngestError('IMAGE_STORAGE_NOT_CONFIGURED', 500);
  }

  const key = `whatsapp-intake/${uuidv4()}.${extensionForImageType(contentType)}`;
  await R2.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );
  return { key, url: `${R2_PUBLIC_URL.replace(/\/$/, '')}/${key}` };
}

async function deleteUploadedKeys(keys: string[]) {
  if (!R2_BUCKET_NAME || keys.length === 0) return;
  await Promise.all(
    keys.map(key => R2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key })))
  );
}

async function postNewListing(request: NextRequest, formData: FormData) {
  const phoneValue = String(formData.get('phone') || '');
  const rawText = String(formData.get('raw_text') || '').trim();
  const messageId = String(formData.get('messageId') || '').trim();
  const manifest = parseManifest(String(formData.get('mediaManifest') || ''));
  const entries = formData.getAll('media');
  if (!messageId || entries.some(entry => typeof entry === 'string') || entries.length !== manifest.length) {
    throw new IngestError('INVALID_MEDIA_MANIFEST', 400);
  }
  if (!rawText && entries.length === 0) throw new IngestError('EMPTY_LISTING', 400);
  if (rawText.length > 30000) throw new IngestError('TEXT_TOO_LONG', 413);

  const payload = {
    operation: 'create',
    phone: phoneValue,
    messageId,
    rawText,
    media: manifest,
  };
  verifyRequest(request, 'POST', payload);

  const totalManifestBytes = manifest.reduce((total, item) => total + item.size, 0);
  if (
    manifest.some(item => item.size > MAX_MEDIA_FILE_BYTES) ||
    totalManifestBytes > MAX_MEDIA_TOTAL_BYTES
  ) {
    throw new IngestError('MEDIA_TOO_LARGE', 413);
  }

  const files = entries as File[];
  const mediaBuffers: Array<{ buffer: Buffer; contentType: string; sha256: string }> = [];
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    const buffer = Buffer.from(await file.arrayBuffer());
    const contentType = detectImageType(buffer);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const expected = manifest[index];
    if (
      buffer.length !== expected.size ||
      sha256 !== expected.sha256 ||
      contentType !== expected.contentType ||
      file.type.toLowerCase() !== expected.contentType
    ) {
      throw new IngestError('MEDIA_MANIFEST_MISMATCH', 400);
    }
    mediaBuffers.push({ buffer, contentType, sha256 });
  }

  const { phone, userDoc } = await getLinkedWhatsAppUser(phoneValue);
  const db = getAdminFirestore();
  const requestFingerprint = hash(
    JSON.stringify({
      rawText,
      media: mediaBuffers.map(({ sha256, contentType }) => ({ sha256, contentType })),
    })
  );
  const propertyId = `wa_${hash(`${digitsOnlyPhone(phone)}:${messageId}`).slice(0, 40)}`;
  const propertyRef = db.collection('properties').doc(propertyId);
  const existingProperty = await propertyRef.get();

  if (existingProperty.exists) {
    const existing = existingProperty.data() || {};
    if (
      existing.userId !== userDoc.id ||
      normalizeWhatsAppPhone(String(existing.whatsappIntake?.phoneNumber || '')) !== phone
    ) {
      throw new IngestError('LISTING_OWNERSHIP_MISMATCH', 403);
    }
    if (existing.whatsappIntake?.requestFingerprint !== requestFingerprint) {
      throw new IngestError('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD', 409);
    }
    return NextResponse.json({
      ok: true,
      reused: true,
      id: propertyId,
      url: makeListingUrl(request, propertyId),
      status: existing.status,
      availableCredits: Number((await userDoc.ref.get()).data()?.listingCredits || 0),
    });
  }

  const analysis = await expertPropertyAnalysis({
    description: rawText || undefined,
    photoDataUris: mediaBuffers.map(({ buffer, contentType }) =>
      `data:${contentType};base64,${buffer.toString('base64')}`
    ),
    preferredLanguage: 'fa',
  });
  const missingFields = analysis.missingFields || [];
  if (missingFields.length > 0) {
    return NextResponse.json(
      { ok: false, code: 'MISSING_FIELDS', missingFields },
      { status: 422 }
    );
  }

  const uploaded: Array<{ key: string; url: string }> = [];
  try {
    for (const media of mediaBuffers) {
      uploaded.push(await uploadImage(media.buffer, media.contentType));
    }

    const propertyData = await buildWhatsAppPropertyData({
      userDocId: userDoc.id,
      userData: userDoc.data(),
      sessionData: { imageUrls: uploaded.map(item => item.url) },
      analysis,
    });
    const now = Timestamp.now();
    propertyData.billingMeta = {
      expiresAt: Timestamp.fromDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
      lastBilledAction: 'LISTING_CREATE',
    };
    propertyData.whatsappIntake = {
      ...propertyData.whatsappIntake,
      phoneNumber: phone,
      messageId,
      requestFingerprint,
    };

    const billing = await checkAndDeductCredit({
      userId: userDoc.id,
      actionType: 'LISTING_CREATE',
      context: {
        idempotencyKey: `whatsapp-listing:${digitsOnlyPhone(phone)}:${messageId}`,
        actor: 'system',
        requestPayload: { requestFingerprint, propertyId },
        relatedEntity: { type: 'property', id: propertyId },
      },
      applyMutation: tx => {
        tx.set(propertyRef, { ...propertyData, createdAt: propertyData.createdAt || now });
      },
    });

    if (billing.reused) {
      const currentProperty = await propertyRef.get();
      if (!currentProperty.exists) throw new Error('IDEMPOTENCY_RECORD_MISSING_PROPERTY');
      const currentData = currentProperty.data() || {};
      if (currentData.whatsappIntake?.requestFingerprint !== requestFingerprint) {
        throw new IngestError('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD', 409);
      }
      const currentImages = new Set<string>(currentData.imageUrls || []);
      const keysToDelete = uploaded
        .filter(item => !currentImages.has(item.url))
        .map(item => item.key);
      await deleteUploadedKeys(keysToDelete);
    }

    const latestUser = await userDoc.ref.get();
    return NextResponse.json({
      ok: true,
      reused: billing.reused,
      id: propertyId,
      url: makeListingUrl(request, propertyId),
      status: propertyData.status,
      availableCredits: Number(latestUser.data()?.listingCredits || 0),
    });
  } catch (error) {
    const propertySnap = await propertyRef.get();
    const savedUrls = new Set<string>(propertySnap.data()?.imageUrls || []);
    const keysToDelete = uploaded
      .filter(item => !savedUrls.has(item.url))
      .map(item => item.key);
    try {
      await deleteUploadedKeys(keysToDelete);
    } catch (cleanupError) {
      console.error('[whatsapp-ingest] Failed to clean up uploaded media:', cleanupError);
    }
    throw error;
  }
}

function getR2KeyFromPublicUrl(value: string) {
  if (!R2_PUBLIC_URL) return null;
  try {
    const publicBase = new URL(R2_PUBLIC_URL);
    const fileUrl = new URL(value);
    const basePath = publicBase.pathname.replace(/\/$/, '');
    if (
      fileUrl.protocol !== 'https:' ||
      fileUrl.host !== publicBase.host ||
      !fileUrl.pathname.startsWith(`${basePath}/whatsapp-intake/`)
    ) {
      return null;
    }
    return decodeURIComponent(fileUrl.pathname.slice(1));
  } catch {
    return null;
  }
}

async function deleteListing(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    throw new IngestError('INVALID_JSON', 400);
  }

  const phoneValue = typeof body.phone === 'string' ? body.phone : '';
  const url = typeof body.url === 'string' ? body.url : '';
  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : '';
  if (!phoneValue || !listingId || !messageId) throw new IngestError('INVALID_DELETE_REQUEST', 400);

  const payload = { operation: 'delete', phone: phoneValue, url, listingId, messageId };
  verifyRequest(request, 'DELETE', payload);
  const { phone, userDoc } = await getLinkedWhatsAppUser(phoneValue);

  if (!/^[A-Za-z0-9_-]{1,150}$/.test(listingId)) {
    throw new IngestError('INVALID_LISTING_ID', 400);
  }
  const urlId = (() => {
    try {
      return new URL(url).pathname.split('/').filter(Boolean).at(-1) || '';
    } catch {
      return '';
    }
  })();
  if (urlId !== listingId) throw new IngestError('LISTING_URL_MISMATCH', 400);

  const db = getAdminFirestore();
  const propertyRef = db.collection('properties').doc(listingId);
  const propertySnap = await propertyRef.get();
  if (!propertySnap.exists) return NextResponse.json({ ok: true, alreadyDeleted: true });

  const propertyData = propertySnap.data() || {};
  if (
    propertyData.source !== 'whatsapp' ||
    propertyData.userId !== userDoc.id ||
    normalizeWhatsAppPhone(String(propertyData.whatsappIntake?.phoneNumber || '')) !== phone
  ) {
    throw new IngestError('LISTING_OWNERSHIP_MISMATCH', 403);
  }

  const imageUrls = Array.isArray(propertyData.imageUrls) ? propertyData.imageUrls : [];
  const imageKeys = imageUrls
    .map((imageUrl: unknown) => (typeof imageUrl === 'string' ? getR2KeyFromPublicUrl(imageUrl) : null))
    .filter((key: string | null): key is string => key !== null);
  if (imageKeys.length > 0 && !R2_BUCKET_NAME) {
    throw new IngestError('IMAGE_STORAGE_NOT_CONFIGURED', 500);
  }
  if (R2_BUCKET_NAME && imageKeys.length > 0) {
    await Promise.all(
      imageKeys.map(key => R2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key })))
    );
  }

  await db.runTransaction(async tx => {
    const latestSnap = await tx.get(propertyRef);
    if (!latestSnap.exists) return;
    const latest = latestSnap.data() || {};
    if (
      latest.source !== 'whatsapp' ||
      latest.userId !== userDoc.id ||
      normalizeWhatsAppPhone(String(latest.whatsappIntake?.phoneNumber || '')) !== phone
    ) {
      throw new IngestError('LISTING_OWNERSHIP_MISMATCH', 403);
    }
    tx.delete(propertyRef);
  });

  return NextResponse.json({ ok: true, deleted: true });
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';
    if (contentType.toLowerCase().includes('multipart/form-data')) {
      if (Number(request.headers.get('content-length') || 0) > MAX_MEDIA_TOTAL_BYTES + 1024 * 1024) {
        throw new IngestError('MEDIA_TOO_LARGE', 413);
      }
      let formData: FormData;
      try {
        formData = await request.formData();
      } catch {
        throw new IngestError('INVALID_MULTIPART_BODY', 400);
      }
      return await postNewListing(request, formData);
    }

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      throw new IngestError('INVALID_JSON', 400);
    }
    if (body.operation === 'credit') return await postCreditAdjustment(request, body);
    if (body.operation === 'whitelist') return await postWhitelistSync(request, body);
    throw new IngestError('UNSUPPORTED_OPERATION', 400);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    return await deleteListing(request);
  } catch (error) {
    return errorResponse(error);
  }
}
