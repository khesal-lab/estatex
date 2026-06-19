import { NextRequest } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';

export type AuthenticatedUser = {
  uid: string;
  email?: string;
  token: Record<string, any>;
};

export async function requireAuth(request: NextRequest): Promise<AuthenticatedUser> {
  const authorization = request.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';

  if (!token) {
    throw new Error('UNAUTHORIZED');
  }

  // We perform local verification without 'checkRevoked' to avoid 
  // unnecessary OAuth2 token exchange which often fails in sandboxed environments.
  const decoded = await getAdminAuth().verifyIdToken(token);
  
  return {
    uid: decoded.uid,
    email: decoded.email,
    token: decoded,
  };
}

export function isAdminUser(user: AuthenticatedUser): boolean {
  const fromClaim = Boolean(user.token.admin === true || user.token.role === 'admin');
  const adminEmail = (process.env.ADMIN_EMAIL || 'sedmohammad@gmail.com').trim().toLowerCase();
  const fallbackByEmail = Boolean(
    adminEmail && user.email && user.email.toLowerCase() === adminEmail
  );
  return fromClaim || fallbackByEmail;
}

export async function requireAdmin(request: NextRequest): Promise<AuthenticatedUser> {
  const user = await requireAuth(request);
  if (!isAdminUser(user)) {
    throw new Error('FORBIDDEN');
  }
  return user;
}
