import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  hasSchedulingConflict,
  isFinalAppointmentWithinWindow,
  validateVisitWindow,
} from './visit-scheduling';

test('validateVisitWindow enforces max 10-day range', () => {
  const error = validateVisitWindow({
    preferredDateStart: new Date('2026-01-01'),
    preferredDateEnd: new Date('2026-01-12'),
    preferredTimeStart: '09:00',
    preferredTimeEnd: '18:00',
  });
  assert.equal(error, 'range_too_long');
});

test('isFinalAppointmentWithinWindow validates date/time boundaries', () => {
  const allowed = isFinalAppointmentWithinWindow({
    finalAppointmentAt: new Date('2026-01-05T10:00:00'),
    preferredDateStart: new Date('2026-01-01'),
    preferredDateEnd: new Date('2026-01-10'),
    preferredTimeStart: '09:00',
    preferredTimeEnd: '18:00',
  });
  assert.equal(allowed, true);

  const denied = isFinalAppointmentWithinWindow({
    finalAppointmentAt: new Date('2026-01-05T20:00:00'),
    preferredDateStart: new Date('2026-01-01'),
    preferredDateEnd: new Date('2026-01-10'),
    preferredTimeStart: '09:00',
    preferredTimeEnd: '18:00',
  });
  assert.equal(denied, false);
});

test('hasSchedulingConflict detects overlapping slots', () => {
  const candidate = new Date('2026-01-10T12:00:00');
  const existing = [new Date('2026-01-10T12:30:00'), new Date('2026-01-12T10:00:00')];
  assert.equal(hasSchedulingConflict(candidate, existing, 60), true);
  assert.equal(hasSchedulingConflict(candidate, [new Date('2026-01-10T14:00:00')], 60), false);
});
