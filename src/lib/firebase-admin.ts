import { getApps, initializeApp, cert, applicationDefault, deleteApp, getApp } from 'firebase-admin/app';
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
 * Initializes the Firebase Admin SDK.
 * CRITICAL: In environments like Firebase Studio, a default app might already exist 
 * with a placeholder ID (e.g., "monospace-13"). We must ensure our app uses the 
 * real Project ID from firebaseConfig.
 */
async function initAdmin() {
  const projectId = firebaseConfig.projectId;

  // Force override environment variables to ensure verifyIdToken uses the correct audience
  process.env.GCLOUD_PROJECT = projectId;
  process.env.GOOGLE_CLOUD_PROJECT = projectId;

  const apps = getApps();
  if (apps.length > 0) {
    const defaultApp = apps.find(a => a.name === '[DEFAULT]') || apps[0];
    // If the existing app's project ID doesn't match our config, we must replace it
    if (defaultApp.options.projectId !== projectId) {
      console.warn(`[firebase-admin] Project ID mismatch. Expected ${projectId} but found ${defaultApp.options.projectId}. Re-initializing...`);
      await deleteApp(defaultApp);
    } else {
      return;
    }
  }

  const serviceAccount = parseServiceAccount();

  if (serviceAccount) {
    initializeApp({
      credential: cert(serviceAccount),
      projectId: projectId
    });
  } else {
    // If no service account is provided, use applicationDefault but explicitly force our projectId
    // This is necessary for verifying tokens in multi-tenant or managed environments like Studio.
    initializeApp({
      credential: applicationDefault(),
      projectId: projectId
    });
    
    console.warn(
      `\n[MakanX Admin Warning] FIREBASE_SERVICE_ACCOUNT_KEY is missing. 
      Admin functions might have limited permissions. Please add your Service Account JSON 
      to the environment variables for full functionality.\n`
    );
  }
}

export function getAdminFirestore() {
  // Note: initializeApp is synchronous if not awaiting deleteApp, 
  // but we handle the mismatch check before returning the service.
  initAdmin();
  return getFirestore();
}

export function getAdminAuth() {
  initAdmin();
  return getAuth();
}
