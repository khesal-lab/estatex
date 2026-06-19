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
  if (!raw) {
    console.warn('[firebase-admin] FIREBASE_SERVICE_ACCOUNT_KEY is missing. Server-side admin features will fail.');
    return null;
  }

  try {
    const parsed = JSON.parse(raw);
    if (parsed.private_key && typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    return parsed;
  } catch (error) {
    console.error('[firebase-admin] Invalid FIREBASE_SERVICE_ACCOUNT_KEY JSON format.', error);
    return null;
  }
}

/**
 * Initializes the Firebase Admin SDK using a dedicated named app.
 * Using a named app ('makanx-admin') prevents conflicts with default apps 
 * provided by the environment that might have incorrect project IDs.
 */
function getAdminApp() {
  const APP_NAME = 'makanx-admin-v2';
  const apps = getApps();
  const existingApp = apps.find(app => app.name === APP_NAME);
  
  if (existingApp) {
    return existingApp;
  }

  const projectId = firebaseConfig.projectId;
  const serviceAccount = parseServiceAccount();

  // If no service account is provided, we fall back to applicationDefault()
  // but we explicitly log that this might cause issues in non-GCP environments.
  const credential = serviceAccount ? cert(serviceAccount) : applicationDefault();

  return initializeApp({
    credential,
    projectId: projectId
  }, APP_NAME);
}

export function getAdminFirestore() {
  return getFirestore(getAdminApp());
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}
