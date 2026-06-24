const DAY_IN_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 10;
export const DEFAULT_APPOINTMENT_DURATION_MINUTES = 60;

export type VisitRequestStatus =
  | 'requested'
  | 'proposed'
  | 'confirmed'
  | 'rejected'
  | 'cancelled';

export type VisitWindowValidationError =
  | 'invalid_date'
  | 'end_before_start'
  | 'range_too_long'
  | 'invalid_time'
  | 'time_end_before_start';

export function isValidTimeString(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

export function parseTimeToMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function normalizeDateOnly(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function validateVisitWindow(input: {
  preferredDateStart: Date;
  preferredDateEnd: Date;
  preferredTimeStart: string;
  preferredTimeEnd: string;
}): VisitWindowValidationError | null {
  const { preferredDateStart, preferredDateEnd, preferredTimeStart, preferredTimeEnd } = input;
  if (Number.isNaN(preferredDateStart.getTime()) || Number.isNaN(preferredDateEnd.getTime())) {
    return 'invalid_date';
  }

  const start = normalizeDateOnly(preferredDateStart);
  const end = normalizeDateOnly(preferredDateEnd);
  if (end.getTime() < start.getTime()) return 'end_before_start';

  const dayDiffMs = end.getTime() - start.getTime();
  if (dayDiffMs > MAX_RANGE_DAYS * DAY_IN_MS) return 'range_too_long';

  if (!isValidTimeString(preferredTimeStart) || !isValidTimeString(preferredTimeEnd)) {
    return 'invalid_time';
  }

  if (parseTimeToMinutes(preferredTimeEnd) <= parseTimeToMinutes(preferredTimeStart)) {
    return 'time_end_before_start';
  }

  return null;
}

export function isFinalAppointmentWithinWindow(input: {
  finalAppointmentAt: Date;
  preferredDateStart: Date;
  preferredDateEnd: Date;
  preferredTimeStart: string;
  preferredTimeEnd: string;
}): boolean {
  const { finalAppointmentAt, preferredDateStart, preferredDateEnd, preferredTimeStart, preferredTimeEnd } = input;
  if (Number.isNaN(finalAppointmentAt.getTime())) return false;

  const dateOnly = normalizeDateOnly(finalAppointmentAt).getTime();
  const start = normalizeDateOnly(preferredDateStart).getTime();
  const end = normalizeDateOnly(preferredDateEnd).getTime();
  if (dateOnly < start || dateOnly > end) return false;

  const minutes = finalAppointmentAt.getHours() * 60 + finalAppointmentAt.getMinutes();
  const minStart = parseTimeToMinutes(preferredTimeStart);
  const minEnd = parseTimeToMinutes(preferredTimeEnd);
  return minutes >= minStart && minutes <= minEnd;
}

export function appointmentsConflict(
  a: Date,
  b: Date,
  durationMinutes = DEFAULT_APPOINTMENT_DURATION_MINUTES
): boolean {
  const diff = Math.abs(a.getTime() - b.getTime());
  return diff < durationMinutes * 60 * 1000;
}

export function hasSchedulingConflict(
  candidate: Date,
  existingAppointments: Date[],
  durationMinutes = DEFAULT_APPOINTMENT_DURATION_MINUTES
): boolean {
  return existingAppointments.some((appointment) => appointmentsConflict(candidate, appointment, durationMinutes));
}
