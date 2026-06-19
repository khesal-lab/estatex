import { getApps, initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { firebaseConfig } from '@/firebase/config';

/**
 * Parses the FIREBASE_SERVICE_ACCOUNT_KEY from environment variables.
 * Handles the potential stringified JSON and newline issues in private keys.
 */
function parseServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    if (parsed.private_key && typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return parsed;
  } catch (error) {
    console.error('[firebase-admin] Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON.', error);
    return null;
  }
}

/**
 * Initializes the Firebase Admin SDK if it hasn't been initialized yet.
 * Explicitly sets the projectId from the app config to resolve "aud" claim mismatches
 * between the issued client token and the server-side verification.
 */
function initAdmin() {
  if (getApps().length > 0) return;

  const serviceAccount = parseServiceAccount();
  const projectId = firebaseConfig.projectId;

  if (serviceAccount) {
    // If a service account is provided, use it along with the explicit project ID
    initializeApp({
      credential: cert(serviceAccount),
      projectId: projectId
    });
  } else {
    // Fallback to applicationDefault but FORCE the correct projectId
    // This resolves the error where the server expects "monospace-13" but gets the real studio ID
    initializeApp({
      credential: applicationDefault(),
      projectId: projectId
    });
  }
}

export function getAdminFirestore() {
  initAdmin();
  return getFirestore();
}

export function getAdminAuth() {
  initAdmin();
  return getAuth();
}
