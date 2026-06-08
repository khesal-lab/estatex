import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { v4 as uuidv4 } from 'uuid';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getAdminFirestore } from '@/lib/firebase-admin';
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
3) اگر اطلاعاتی ناقص باشد، همان‌جا از شما درخواست می‌شود.

پس از تکمیل اطلاعات، آگهی شما ثبت و کد آگهی برایتان ارسال می‌شود.`;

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
  const db = getAdminFirestore();
  const normalized = normalizePhone(fromPhone);
  const rawMatch = await db
    .collection('users')
    .where('whatsappVerified', '==', true)
    .where('whatsappNumber', '==', normalized)
    .limit(1)
    .get();

  if (!rawMatch.empty) return rawMatch.docs[0];

  const fallback = await db.collection('users').where('whatsappVerified', '==', true).limit(300).get();
  return fallback.docs.find(d => digitsOnly((d.data() as any).whatsappNumber) === digitsOnly(normalized));
}

async function getManagerConfig() {
  const db = getAdminFirestore();
  const snap = await db.collection('systemSettings').doc('whatsappIntake').get();
  return (snap.data() || {}) as {
    managerPhoneNumber?: string;
    enabled?: boolean;
  };
}

async function buildAnalysisFromSession(sessionData: any, incoming: { textParts: string[]; newAudioDataUri?: string }) {
  const descriptionParts = [...(sessionData.descriptionParts || []), ...incoming.textParts];
  const description = descriptionParts.join('\n').trim();
  const photoDataUris = (sessionData.imageUrls || []).slice(0, 6);

  const analysis = await expertPropertyAnalysis({
    description: description || undefined,
    photoDataUris: photoDataUris.length ? photoDataUris : undefined,
    audioDataUri: incoming.newAudioDataUri,
    preferredLanguage: 'fa',
  });

  return { analysis, descriptionParts };
}

function missingFieldsToText(missingFields: string[]) {
  const labels = missingFields.map(key => MISSING_FIELD_LABELS_FA[key] || key);
  return labels.join('، ');
}

async function createPropertyFromWhatsApp(params: {
  userDocId: string;
  userData: any;
  sessionData: any;
  analysis: ExpertAnalysisOutput;
}) {
  const db = getAdminFirestore();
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

  const propertyRef = db.collection('properties').doc();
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

  const userRef = db.collection('users').doc(userDocId);
  const userCredits = Number(userData.listingCredits || 0);
  if (userCredits <= 0) {
    throw new Error('NO_CREDITS');
  }

  await db.runTransaction(async tx => {
    tx.set(propertyRef, propertyData);
    tx.update(userRef, { listingCredits: FieldValue.increment(-1) });
  });

  return propertyRef.id;
}

async function processSingleMessage(message: WhatsAppMessage, targetBusinessNumber?: string) {
  const db = getAdminFirestore();
  const normalizedFrom = normalizePhone(message.from);

  const userSnap = await resolveIntakeUserByPhone(normalizedFrom);
  if (!userSnap) {
    await sendWhatsAppTextMessage(
      normalizedFrom,
      'این شماره در سامانه تایید نشده است. لطفاً ابتدا در پروفایل خود شماره واتس‌اپ را تایید کنید.'
    );
    return;
  }

  const userData = userSnap.data() as any;
  const sessionId = digitsOnly(normalizedFrom);
  const sessionRef = db.collection('whatsappIntakeSessions').doc(sessionId);
  const sessionSnap = await sessionRef.get();
  const sessionData = sessionSnap.exists
    ? (sessionSnap.data() as any)
    : {
        createdAt: Timestamp.now(),
        imageUrls: [],
        descriptionParts: [],
      };

  let welcomeSent = false;
  if (!sessionSnap.exists) {
    try {
      await sendWhatsAppTextMessage(normalizedFrom, FIRST_MESSAGE_WELCOME_FA);
      welcomeSent = true;
    } catch (error) {
      console.error('[whatsapp] failed to send first welcome message:', error);
    }
  }

  const newTextParts: string[] = [];
  let newAudioDataUri: string | undefined;
  const newImageUrls: string[] = [];

  if (message.type === 'text' && message.text?.body) {
    newTextParts.push(message.text.body.trim());
  }

  const imageMediaId = message.image?.id;
  const audioMediaId = message.audio?.id || message.voice?.id;

  if (imageMediaId) {
    const media = await downloadWhatsAppMedia(imageMediaId, message.image?.mime_type || 'image/jpeg');
    const uploadedUrl = await uploadImageToR2(media.buffer, media.contentType);
    newImageUrls.push(uploadedUrl);
  }

  if (audioMediaId) {
    const media = await downloadWhatsAppMedia(audioMediaId, message.audio?.mime_type || message.voice?.mime_type || 'audio/ogg');
    newAudioDataUri = toDataUri(media.buffer, media.contentType);
  }

  const mergedSession = {
    ...sessionData,
    imageUrls: [...(sessionData.imageUrls || []), ...newImageUrls].slice(0, 15),
  };

  const { analysis, descriptionParts } = await buildAnalysisFromSession(mergedSession, {
    textParts: newTextParts,
    newAudioDataUri,
  });

  const missingFields = analysis.missingFields || [];
  const updatePayload: any = {
    phoneNumber: normalizedFrom,
    userId: userSnap.id,
    userDisplayName: userData.displayName?.fa || userData.email || 'User',
    managerPhoneNumber: targetBusinessNumber || null,
    updatedAt: Timestamp.now(),
    lastInboundAt: Timestamp.now(),
    descriptionParts,
    imageUrls: mergedSession.imageUrls,
    missingFields,
    lastMessageType: message.type,
  };

  if (!sessionSnap.exists) updatePayload.createdAt = Timestamp.now();
  if (!sessionSnap.exists && welcomeSent) updatePayload.welcomeSentAt = Timestamp.now();

  if (missingFields.length > 0) {
    updatePayload.status = 'awaiting_missing';
    await sessionRef.set(updatePayload, { merge: true });
    await sendWhatsAppTextMessage(
      normalizedFrom,
      `برای تکمیل آگهی، لطفاً این موارد را ارسال کنید: ${missingFieldsToText(missingFields)}.\nمی‌توانید پاسخ را به‌صورت متن یا ویس بفرستید.`
    );
    return;
  }

  try {
    const propertyId = await createPropertyFromWhatsApp({
      userDocId: userSnap.id,
      userData,
      sessionData: mergedSession,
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

export async function handleWhatsAppWebhook(payload: any) {
  const db = getAdminFirestore();
  const managerConfig = await getManagerConfig();
  if (managerConfig.enabled === false) return;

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
