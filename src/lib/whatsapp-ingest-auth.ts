import crypto from 'crypto';

export const WHATSAPP_INGEST_PATH = '/api/whatsapp-ingest';
export const WHATSAPP_INGEST_MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

export function canonicalizeIngestRequest(method: string, timestamp: string, payload: unknown) {
  return `${timestamp}.${method.toUpperCase()}.${WHATSAPP_INGEST_PATH}.${JSON.stringify(payload)}`;
}

export function signIngestRequest(secret: string, method: string, timestamp: string, payload: unknown) {
  return crypto
    .createHmac('sha256', secret)
    .update(canonicalizeIngestRequest(method, timestamp, payload))
    .digest('hex');
}

export function verifyIngestSignature(expected: string, provided: string) {
  if (!/^[a-f\d]{64}$/i.test(expected) || !/^[a-f\d]{64}$/i.test(provided)) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided, 'hex'));
}

export function isFreshIngestTimestamp(timestamp: string, now = Date.now()) {
  if (!/^\d{13}$/.test(timestamp)) return false;
  const parsed = Number(timestamp);
  return Number.isSafeInteger(parsed) && Math.abs(now - parsed) <= WHATSAPP_INGEST_MAX_CLOCK_SKEW_MS;
}

export function normalizeWhatsAppPhone(value: string) {
  let cleaned = value.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00')) cleaned = `+${cleaned.slice(2)}`;
  if (!cleaned.startsWith('+')) cleaned = `+${cleaned}`;
  return /^\+\d{7,15}$/.test(cleaned) ? cleaned : '';
}

export function digitsOnlyPhone(value: string) {
  return value.replace(/\D/g, '');
}
