import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  canonicalizeIngestRequest,
  digitsOnlyPhone,
  isFreshIngestTimestamp,
  normalizeWhatsAppPhone,
  signIngestRequest,
  verifyIngestSignature,
  WHATSAPP_INGEST_MAX_CLOCK_SKEW_MS,
} from './whatsapp-ingest-auth';

test('ingest signatures bind method and request payload', () => {
  const timestamp = '1796473730314';
  const payload = { operation: 'credit', phone: '905551112233', amount: 5, messageId: 'message-1' };
  const signature = signIngestRequest('a-secure-test-key', 'POST', timestamp, payload);

  assert.equal(verifyIngestSignature(signature, signature), true);
  assert.equal(
    verifyIngestSignature(
      signature,
      signIngestRequest('a-secure-test-key', 'POST', timestamp, { ...payload, amount: -5 })
    ),
    false
  );
  assert.notEqual(
    canonicalizeIngestRequest('POST', timestamp, payload),
    canonicalizeIngestRequest('DELETE', timestamp, payload)
  );
});

test('whitelist sync signatures bind the phone and active state', () => {
  const timestamp = '1796473730314';
  const payload = {
    operation: 'whitelist',
    phone: '905551112233',
    active: false,
    contactName: '',
    syncId: '4c4a7be4-38ef-4a14-9f4d-57d98b4bd681',
  };
  const signature = signIngestRequest('a-secure-test-key', 'POST', timestamp, payload);

  assert.equal(verifyIngestSignature(signature, signature), true);
  assert.equal(
    verifyIngestSignature(
      signature,
      signIngestRequest('a-secure-test-key', 'POST', timestamp, { ...payload, active: true })
    ),
    false
  );
});

test('ingest timestamps reject stale, malformed, and overly future values', () => {
  const now = 1_800_000_000_000;

  assert.equal(isFreshIngestTimestamp(String(now), now), true);
  assert.equal(isFreshIngestTimestamp(String(now - WHATSAPP_INGEST_MAX_CLOCK_SKEW_MS - 1), now), false);
  assert.equal(isFreshIngestTimestamp(String(now + WHATSAPP_INGEST_MAX_CLOCK_SKEW_MS + 1), now), false);
  assert.equal(isFreshIngestTimestamp('not-a-timestamp', now), false);
});

test('WhatsApp phone normalization emits E.164-like digits and supports matching', () => {
  assert.equal(normalizeWhatsAppPhone('0090 555 111 22 33'), '+905551112233');
  assert.equal(digitsOnlyPhone('+90 (555) 111-22-33'), '905551112233');
  assert.equal(normalizeWhatsAppPhone('abc'), '');
});
