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
 * Initializes the Firebase Admin SDK using a named app to avoid conflicts 
 * with the default app provided by the environment (e.g., Firebase Studio).
 */
function getAdminApp() {
  const APP_NAME = 'makanx-admin';
  const apps = getApps();
  const existingApp = apps.find(app => app.name === APP_NAME);
  
  if (existingApp) {
    return existingApp;
  }

  const projectId = firebaseConfig.projectId;
  const serviceAccount = parseServiceAccount();

  return initializeApp({
    credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
    projectId: projectId
  }, APP_NAME);
}

export function getAdminFirestore() {
  const app = getAdminApp();
  return getFirestore(app);
}

export function getAdminAuth() {
  const app = getAdminApp();
  return getAuth(app);
}
