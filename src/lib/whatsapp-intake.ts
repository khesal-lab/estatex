import { Timestamp } from 'firebase-admin/firestore';
import { v4 as uuidv4 } from 'uuid';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { checkAndDeductCredit } from '@/lib/billing/service';
import { getLinkedWhatsAppUser } from '@/lib/whatsapp-whitelist';
import { R2, R2_BUCKET_NAME, R2_PUBLIC_URL } from '@/lib/r2';
import { expertPropertyAnalysis, type ExpertAnalysisOutput } from '@/ai/flows/expert-property-analysis';
import { syncPropertyTranslations } from '@/ai/flows/sync-property-translations';
import { generateEmbedding } from '@/ai/flows/generate-embedding';

type WhatsAppMessage = {
  id: string;
  from: string;
  type: 'text' | 'image' | 'audio' | 'voice' | string;
  text?: { body?: string };
  image?: { id?: string; mime_type?: string };
  audio?: { id?: string; mime_type?: string };
  voice?: { id?: string; mime_type?: string };
};

const GRAPH_BASE_URL = 'https://graph.facebook.com';
const GRAPH_API_VERSION = process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0';
const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

const MISSING_FIELD_LABELS_FA: Record<string, string> = {
  price: 'قیمت',
  size: 'متراژ',
  netSize: 'متراژ مفید',
  roomLayout: 'تعداد اتاق',
  bedrooms: 'تعداد اتاق خواب',
  bathrooms: 'تعداد سرویس بهداشتی',
  yearBuilt: 'سال ساخت',
  floorLevel: 'طبقه',
  totalFloors: 'تعداد طبقات',
  heatingSystem: 'سیستم گرمایش',
  monthlyFee: 'شارژ ماهانه',
  occupancyStatus: 'وضعیت سکونت',
  deedStatus: 'وضعیت سند',
  transactionType: 'نوع معامله',
  category: 'نوع ملک',
  location: 'لوکیشن/آدرس',
};

const FIRST_MESSAGE_WELCOME_FA = `به سرویس ثبت آگهی Estatex خوش آمدید 👋
این شماره فقط برای ثبت آگهی ملک در واتس‌اپ است.

برای ثبت آگهی:
1) اطلاعات ملک را به‌صورت متن یا ویس ارسال کنید.
2) عکس‌های ملک را ارسال کنید.
3) برای پایان ارسال اطلاعات، فقط کاراکتر # را ارسال کنید.
4) اگر اطلاعاتی ناقص باشد، همان‌جا از شما درخواست می‌شود.

پس از تکمیل اطلاعات، آگهی شما ثبت و کد آگهی برایتان ارسال می‌شود.`;

const SESSION_TIMEOUT_MS = 60 * 60 * 1000;
const MAX_TEXT_PARTS = 120;
const MAX_TEXT_PART_LENGTH = 2000;
const ALLOWED_MESSAGE_TYPES = new Set(['text', 'image', 'audio', 'voice']);

function normalizePhone(value?: string | null) {
  if (!value) return '';
  let cleaned = value.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00')) cleaned = `+${cleaned.slice(2)}`;
  if (!cleaned.startsWith('+')) cleaned = `+${cleaned}`;
  return cleaned;
}

function digitsOnly(value?: string | null) {
  return (value || '').replace(/\D/g, '');
}

function sanitizeIncomingText(input?: string | null) {
  if (!input) return '';
  let safe = input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, ' ')
    .replace(/(?:javascript|vbscript|data)\s*:|onerror=|onload=/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (safe.length > MAX_TEXT_PART_LENGTH) {
    safe = safe.slice(0, MAX_TEXT_PART_LENGTH);
  }

  return safe;
}

function toDateMaybe(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value?.toDate === 'function') return value.toDate();
  return null;
}

function isSessionTimedOut(sessionData: any, now: Date) {
  const firstInboundAt = toDateMaybe(sessionData?.firstInboundAt) || toDateMaybe(sessionData?.createdAt);
  if (!firstInboundAt) return false;
  return now.getTime() - firstInboundAt.getTime() >= SESSION_TIMEOUT_MS;
}

function isTerminalSessionStatus(status?: string) {
  return status === 'completed' || status === 'error';
}

function toDataUri(buffer: Buffer, mimeType: string) {
  return `data:${mimeType};base64,${buffer.toString('base64')}`;
}

function fileExtFromMime(mimeType: string) {
  if (mimeType.includes('jpeg')) return 'jpg';
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('gif')) return 'gif';
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('mpeg')) return 'mp3';
  if (mimeType.includes('mp4')) return 'mp4';
  return 'bin';
}

function assertGraphResourceId(id: string, name: string) {
  if (!/^[0-9]+$/.test(id)) {
    throw new Error(`Invalid ${name} format.`);
  }
}

async function sendWhatsAppTextMessage(to: string, body: string) {
  if (!WHATSAPP_ACCESS_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    console.warn('[whatsapp] Missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID.');
    return;
  }
  assertGraphResourceId(WHATSAPP_PHONE_NUMBER_ID, 'phone number id');

  await fetch(`${GRAPH_BASE_URL}/${GRAPH_API_VERSION}/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: digitsOnly(to),
      text: { body },
    }),
  });
}

async function getMediaDownloadInfo(mediaId: string) {
  if (!WHATSAPP_ACCESS_TOKEN) throw new Error('WHATSAPP_ACCESS_TOKEN is missing.');
  assertGraphResourceId(mediaId, 'media id');

  const response = await fetch(`${GRAPH_BASE_URL}/${GRAPH_API_VERSION}/${mediaId}`, {
    headers: { Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}` },
  });

  if (!response.ok) throw new Error(`Failed to read WhatsApp media metadata: ${response.statusText}`);
  return response.json() as Promise<{ url: string; mime_type?: string }>;
}

function assertAllowedWhatsAppMediaUrl(inputUrl: string) {
  const url = new URL(inputUrl);
  const host = url.hostname.toLowerCase();
  const isAllowedHost =
    host.endsWith('.facebook.com') ||
    host.endsWith('.fbcdn.net') ||
    host === 'lookaside.fbsbx.com';

  if (url.protocol !== 'https:' || !isAllowedHost) {
    throw new Error('Untrusted WhatsApp media URL.');
  }
}

async function downloadWhatsAppMedia(mediaId: string, fallbackMimeType = 'application/octet-stream') {
  const media = await getMediaDownloadInfo(mediaId);
  assertAllowedWhatsAppMediaUrl(media.url);
  if (!WHATSAPP_ACCESS_TOKEN) throw new Error('WHATSAPP_ACCESS_TOKEN is missing.');

  const fileRes = await fetch(media.url, {
    headers: { Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}` },
  });
  if (!fileRes.ok) throw new Error(`Failed to download WhatsApp media: ${fileRes.statusText}`);

  const contentType = media.mime_type || fallbackMimeType;
  const arrayBuffer = await fileRes.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  return { buffer, contentType };
}

async function uploadImageToR2(buffer: Buffer, mimeType: string) {
  if (!R2_BUCKET_NAME || !R2_PUBLIC_URL) {
    throw new Error('R2 is not configured for WhatsApp image intake.');
  }
  const extension = fileExtFromMime(mimeType);
  const fileName = `whatsapp-intake/${uuidv4()}.${extension}`;

  await R2.send(
    new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: fileName,
      Body: buffer,
      ContentType: mimeType,
    })
  );

  return `${R2_PUBLIC_URL}/${fileName}`;
}

async function resolveIntakeUserByPhone(fromPhone: string) {
  try {
    return (await getLinkedWhatsAppUser(fromPhone)).userDoc;
  } catch (error) {
    if (
      error instanceof Error &&
      ['AGENT_NOT_WHITELISTED', 'WHATSAPP_ACCOUNT_NOT_LINKED'].includes(error.message)
    ) {
      return null;
    }
    throw error;
  }
}

async function getManagerConfig() {
  const db = getAdminFirestore();
  const snap = await db.collection('systemSettings').doc('whatsappIntake').get();
  return (snap.data() || {}) as {
    managerPhoneNumber?: string;
    enabled?: boolean;
  };
}

async function buildAnalysisFromSession(sessionData: any) {
  const descriptionParts = [...(sessionData.descriptionParts || [])];
  const description = descriptionParts.join('\n').trim();
  const photoDataUris = (sessionData.imageUrls || []).slice(0, 6);

  const analysis = await expertPropertyAnalysis({
    description: description || undefined,
    photoDataUris: photoDataUris.length ? photoDataUris : undefined,
    audioDataUri: sessionData.latestAudioDataUri || undefined,
    preferredLanguage: 'fa',
  });

  return { analysis, descriptionParts };
}

function missingFieldsToText(missingFields: string[]) {
  const labels = missingFields.map(key => MISSING_FIELD_LABELS_FA[key] || key);
  return labels.join('، ');
}

export async function buildWhatsAppPropertyData(params: {
  userDocId: string;
  userData: any;
  sessionData: any;
  analysis: ExpertAnalysisOutput;
}) {
  const { userDocId, userData, sessionData, analysis } = params;

  const titleFa = analysis.title?.fa || '';
  const descriptionFa = analysis.description?.fa || '';
  const summaryFa = analysis.summary?.fa || titleFa;

  const interiorFa = (analysis.features?.interior || []).map(f => f.fa || '').filter(Boolean);
  const exteriorFa = (analysis.features?.exterior || []).map(f => f.fa || '').filter(Boolean);
  const viewFa = (analysis.features?.view || []).map(f => f.fa || '').filter(Boolean);

  const synced = await syncPropertyTranslations({
    title: titleFa,
    description: descriptionFa,
    summary: summaryFa,
    voice_primer: analysis.voice_primer?.fa || '',
    interiorFeatures: interiorFa,
    exteriorFeatures: exteriorFa,
    viewFeatures: viewFa,
    sourceLanguage: 'fa',
  });

  const locationAddress = analysis.location?.address || '';
  const searchString = `${synced.title.fa} - ${analysis.category?.sub || ''} - ${analysis.specs?.roomLayout || ''} - ${locationAddress} - ${synced.seo_keywords.fa}`;
  const embedding = await generateEmbedding(searchString);
  const safeEmbedding = Array.isArray(embedding) ? embedding.map(v => Number(v)) : [];

  const now = Timestamp.now();
  const isApproved = !!analysis.moderation?.isApproved;
  const priceValue = Number(analysis.specs?.price || 0);
  const transactionType = analysis.specs?.transactionType === 'rent' ? 'rent' : 'sale';

  const propertyData: any = {
    userId: userDocId,
    createdAt: now,
    status: isApproved ? 'published' : 'pending',
    imageUrls: (sessionData.imageUrls || []).slice(0, 15),
    title: synced.title,
    description: synced.description,
    aiSummary: synced.summary,
    voice_primer: synced.voice_primer,
    sales_hooks: analysis.sales_hooks || [],
    seo_keywords: synced.seo_keywords,
    search_string: searchString,
    embedding: safeEmbedding,
    transactionType,
    propertyType: analysis.category?.sub || 'daire',
    price: transactionType === 'rent' ? 0 : priceValue,
    rentPrice: transactionType === 'rent' ? priceValue : 0,
    deposit: Number(analysis.specs?.deposit || 0),
    currency: analysis.specs?.currency || '',
    size: Number(analysis.specs?.size || 0),
    netSize: analysis.specs?.netSize ?? null,
    bedrooms: Number(analysis.specs?.bedrooms || 0),
    bathrooms: Number(analysis.specs?.bathrooms || 0),
    yearBuilt: analysis.specs?.yearBuilt ?? null,
    roomLayout: analysis.specs?.roomLayout ?? null,
    floorLevel: analysis.specs?.floorLevel ?? null,
    totalFloors: analysis.specs?.totalFloors ?? null,
    isFurnished: !!analysis.specs?.isFurnished,
    heatingSystem: analysis.specs?.heatingSystem ?? null,
    monthlyFee: analysis.specs?.monthlyFee ?? null,
    occupancyStatus: analysis.specs?.occupancyStatus ?? null,
    deedStatus: analysis.specs?.deedStatus || 'null',
    suitableForCitizenship: !!analysis.specs?.suitableForCitizenship,
    siteInside: !!analysis.specs?.siteInside,
    loanSuitable: !!analysis.specs?.loanSuitable,
    tradeInAvailable: !!analysis.specs?.tradeInAvailable,
    location: analysis.location
      ? {
          lat: Number(analysis.location.lat || 0),
          lng: Number(analysis.location.lng || 0),
          address: analysis.location.address || '',
        }
      : null,
    region: analysis.location?.region || 'other',
    aiAnalysis: analysis.analysis || {
      studentSuitability: 5,
      familySuitability: 5,
      investmentPotential: 5,
      luxuryLevel: 5,
    },
    interiorFeatures: synced.interiorFeatures,
    exteriorFeatures: synced.exteriorFeatures,
    viewFeatures: synced.viewFeatures,
    viewCount: 0,
    likeCount: 0,
    source: 'whatsapp',
    whatsappIntake: {
      phoneNumber: userData.whatsappNumber || '',
      createdByPhone: true,
      createdAt: now,
    },
  };

  return propertyData;
}

async function createPropertyFromWhatsApp(params: {
  userDocId: string;
  userData: any;
  sessionData: any;
  analysis: ExpertAnalysisOutput;
}) {
  const db = getAdminFirestore();
  const { userDocId, userData } = params;
  const propertyData = await buildWhatsAppPropertyData(params);
  const sessionStartedAt =
    toDateMaybe(params.sessionData.createdAt) || toDateMaybe(params.sessionData.firstInboundAt);
  if (!sessionStartedAt) throw new Error('MISSING_SESSION_TIMESTAMP');

  const sessionKey = `${digitsOnly(normalizePhone(userData.whatsappNumber))}_${sessionStartedAt.getTime()}`;
  const propertyRef = db.collection('properties').doc(`wa_legacy_${sessionKey}`);
  const now = Timestamp.now();
  propertyData.billingMeta = {
    expiresAt: Timestamp.fromDate(new Date(now.toDate().getTime() + 30 * 24 * 60 * 60 * 1000)),
    lastBilledAction: 'LISTING_CREATE',
  };

  try {
    await checkAndDeductCredit({
      userId: userDocId,
      actionType: 'LISTING_CREATE',
      context: {
        idempotencyKey: `legacy-whatsapp:${sessionKey}`,
        actor: 'system',
        requestPayload: { sessionKey },
        relatedEntity: { type: 'property', id: propertyRef.id },
      },
      applyMutation: tx => {
        tx.set(propertyRef, propertyData);
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'INSUFFICIENT_CREDITS') {
      throw new Error('NO_CREDITS');
    }
    throw error;
  }

  return propertyRef.id;
}

async function finalizeIntakeSession(params: {
  sessionRef: any;
  sessionData: any;
  userDocId: string;
  userData: any;
  normalizedFrom: string;
  finalizeReason: 'hash' | 'timeout';
}) {
  const { sessionRef, sessionData, userDocId, userData, normalizedFrom, finalizeReason } = params;
  const nowTs = Timestamp.now();
  const { analysis, descriptionParts } = await buildAnalysisFromSession(sessionData);
  const missingFields = analysis.missingFields || [];

  const updatePayload: any = {
    updatedAt: nowTs,
    finalizedAt: nowTs,
    finalizedBy: finalizeReason,
    descriptionParts,
    imageUrls: (sessionData.imageUrls || []).slice(0, 15),
    missingFields,
  };

  if (missingFields.length > 0) {
    updatePayload.status = 'awaiting_missing';
    await sessionRef.set(updatePayload, { merge: true });
    await sendWhatsAppTextMessage(
      normalizedFrom,
      `برای تکمیل آگهی، لطفاً این موارد را ارسال کنید: ${missingFieldsToText(missingFields)}.\nپس از تکمیل، دوباره # را ارسال کنید.`
    );
    return;
  }

  try {
    const propertyId = await createPropertyFromWhatsApp({
      userDocId,
      userData,
      sessionData,
      analysis,
    });

    updatePayload.status = 'completed';
    updatePayload.propertyId = propertyId;
    await sessionRef.set(updatePayload, { merge: true });

    await sendWhatsAppTextMessage(
      normalizedFrom,
      `آگهی شما با موفقیت ثبت شد. کد آگهی: ${propertyId}\nپس از بررسی نهایی، نتیجه انتشار در پنل شما قابل مشاهده است.`
    );
  } catch (error: any) {
    updatePayload.status = 'error';
    updatePayload.lastError = error?.message || 'Unknown error';
    await sessionRef.set(updatePayload, { merge: true });

    if (error?.message === 'NO_CREDITS') {
      await sendWhatsAppTextMessage(
        normalizedFrom,
        'اعتبار ثبت آگهی شما کافی نیست. لطفاً از طریق پنل کاربری اعتبار خود را افزایش دهید.'
      );
      return;
    }

    await sendWhatsAppTextMessage(
      normalizedFrom,
      'در ثبت آگهی از طریق واتس‌اپ خطایی رخ داد. لطفاً کمی بعد دوباره تلاش کنید یا از پنل سایت اقدام نمایید.'
    );
  }
}

async function processSingleMessage(message: WhatsAppMessage, targetBusinessNumber?: string) {
  const db = getAdminFirestore();
  const normalizedFrom = normalizePhone(message.from);

  const userSnap = await resolveIntakeUserByPhone(normalizedFrom);
  if (!userSnap) {
    await sendWhatsAppTextMessage(
      normalizedFrom,
      'این شماره هنوز به حساب MakanX متصل نشده است. ابتدا ثبت‌نام کنید و از مدیریت بخواهید شماره را به حساب شما متصل کند.'
    );
    return;
  }

  const messageType = (message.type || '').toLowerCase();
  if (!ALLOWED_MESSAGE_TYPES.has(messageType)) {
    await sendWhatsAppTextMessage(
      normalizedFrom,
      'برای امنیت سیستم، فقط متن، عکس و ویس پذیرفته می‌شود.'
    );
    return;
  }

  const userData = userSnap.data() as any;
  const sessionId = digitsOnly(normalizedFrom);
  const sessionRef = db.collection('whatsappIntakeSessions').doc(sessionId);
  const sessionSnap = await sessionRef.get();
  const now = new Date();
  const nowTs = Timestamp.fromDate(now);

  let isNewSession = !sessionSnap.exists;
  let sessionData = sessionSnap.exists ? (sessionSnap.data() as any) : {};
  if (sessionSnap.exists && isTerminalSessionStatus(sessionData?.status)) {
    isNewSession = true;
    sessionData = {};
  }

  if (isNewSession) {
    try {
      await sendWhatsAppTextMessage(normalizedFrom, FIRST_MESSAGE_WELCOME_FA);
    } catch (error) {
      console.error('[whatsapp] failed to send first welcome message:', error);
    }
  }

  const rawText = messageType === 'text' ? (message.text?.body || '') : '';
  const hasManualEndMarker = rawText.includes('#');
  const textWithoutEndMarker = rawText.replace(/#/g, ' ');
  const sanitizedText = sanitizeIncomingText(textWithoutEndMarker);

  const newTextParts: string[] = sanitizedText ? [sanitizedText] : [];
  const newImageUrls: string[] = [];
  let latestAudioDataUri = sessionData.latestAudioDataUri as string | undefined;

  const imageMediaId = message.image?.id;
  const audioMediaId = message.audio?.id || message.voice?.id;

  if (imageMediaId) {
    const media = await downloadWhatsAppMedia(imageMediaId, message.image?.mime_type || 'image/jpeg');
    const uploadedUrl = await uploadImageToR2(media.buffer, media.contentType);
    newImageUrls.push(uploadedUrl);
  }

  if (audioMediaId) {
    const media = await downloadWhatsAppMedia(audioMediaId, message.audio?.mime_type || message.voice?.mime_type || 'audio/ogg');
    latestAudioDataUri = toDataUri(media.buffer, media.contentType);
  }

  const mergedDescriptionParts = [...(sessionData.descriptionParts || []), ...newTextParts].slice(-MAX_TEXT_PARTS);
  const mergedImageUrls = [...(sessionData.imageUrls || []), ...newImageUrls].slice(0, 15);
  const firstInboundAt = isNewSession ? nowTs : (sessionData.firstInboundAt || sessionData.createdAt || nowTs);

  const updatePayload: any = {
    phoneNumber: normalizedFrom,
    userId: userSnap.id,
    userDisplayName: userData.displayName?.fa || userData.email || 'User',
    managerPhoneNumber: targetBusinessNumber || sessionData.managerPhoneNumber || null,
    status: 'collecting',
    updatedAt: nowTs,
    lastInboundAt: nowTs,
    firstInboundAt,
    descriptionParts: mergedDescriptionParts,
    imageUrls: mergedImageUrls,
    latestAudioDataUri: latestAudioDataUri || null,
    missingFields: [],
    lastMessageType: message.type,
    lastError: null,
  };
  if (isNewSession) updatePayload.createdAt = nowTs;

  await sessionRef.set(updatePayload, { merge: true });

  const shouldFinalizeByTimeout = isSessionTimedOut({ firstInboundAt }, now);
  if (hasManualEndMarker || shouldFinalizeByTimeout) {
    await finalizeIntakeSession({
      sessionRef,
      sessionData: {
        ...sessionData,
        ...updatePayload,
      },
      userDocId: userSnap.id,
      userData,
      normalizedFrom,
      finalizeReason: hasManualEndMarker ? 'hash' : 'timeout',
    });
    return;
  }
}

async function finalizeExpiredSessions() {
  const db = getAdminFirestore();
  const cutoff = Timestamp.fromDate(new Date(Date.now() - SESSION_TIMEOUT_MS));
  let expiredSnap;
  try {
    expiredSnap = await db
      .collection('whatsappIntakeSessions')
      .where('status', 'in', ['collecting', 'awaiting_missing'])
      .where('firstInboundAt', '<=', cutoff)
      .limit(25)
      .get();
  } catch (error) {
    console.error('[whatsapp] finalize expired sessions query failed:', error);
    return;
  }

  for (const docSnap of expiredSnap.docs) {
    const sessionData = docSnap.data() as any;
    const normalizedFrom = normalizePhone(sessionData.phoneNumber);
    if (!normalizedFrom) continue;

    const userDocId = typeof sessionData.userId === 'string' ? sessionData.userId : '';
    if (!userDocId) continue;
    const userSnap = await db.collection('users').doc(userDocId).get();
    if (!userSnap.exists) continue;

    await finalizeIntakeSession({
      sessionRef: docSnap.ref,
      sessionData,
      userDocId,
      userData: userSnap.data() || {},
      normalizedFrom,
      finalizeReason: 'timeout',
    });
  }
}

export async function handleWhatsAppWebhook(payload: any) {
  const db = getAdminFirestore();
  const managerConfig = await getManagerConfig();
  if (managerConfig.enabled === false) return;
  await finalizeExpiredSessions();

  const entries = Array.isArray(payload?.entry) ? payload.entry : [];

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const value = change?.value;
      const metadataPhone = normalizePhone(value?.metadata?.display_phone_number);
      const configuredManager = normalizePhone(managerConfig.managerPhoneNumber);

      if (configuredManager && digitsOnly(metadataPhone) !== digitsOnly(configuredManager)) {
        continue;
      }

      const messages: WhatsAppMessage[] = Array.isArray(value?.messages) ? value.messages : [];
      for (const message of messages) {
        if (!message?.id || !message?.from) continue;

        const dedupeRef = db.collection('whatsappProcessedMessages').doc(message.id);
        const alreadyProcessed = await dedupeRef.get();
        if (alreadyProcessed.exists) continue;

        await dedupeRef.set({
          processedAt: Timestamp.now(),
          from: normalizePhone(message.from),
          type: message.type,
        });

        await processSingleMessage(message, metadataPhone);
      }
    }
  }
}
