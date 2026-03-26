'use client';

import { logEvent as firebaseLogEvent, Analytics } from 'firebase/analytics';

/**
 * Logs a custom event to Google Analytics.
 * 
 * @param analytics The analytics instance from useAnalytics()
 * @param eventName Name of the event (e.g., 'button_click')
 * @param eventParams Additional data to send with the event
 */
export function logCustomEvent(analytics: Analytics | null, eventName: string, eventParams?: Record<string, any>) {
  if (analytics) {
    firebaseLogEvent(analytics, eventName, eventParams);
  }
}
