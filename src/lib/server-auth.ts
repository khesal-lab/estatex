import { NextRequest } from 'next/server';
import { getAdminAuth } from '@/lib/firebase-admin';

const FALLBACK_ADMIN_EMAIL = 'sedmohammad@gmail.com';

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

  const decoded = await getAdminAuth().verifyIdToken(token, true);
  return {
    uid: decoded.uid,
    email: decoded.email,
    token: decoded,
  };
}

export function isAdminUser(user: AuthenticatedUser): boolean {
  const fromClaim = Boolean(user.token.admin === true || user.token.role === 'admin');
  const fallbackByEmail = Boolean(
    user.email && user.email.toLowerCase() === (process.env.ADMIN_EMAIL || FALLBACK_ADMIN_EMAIL).toLowerCase()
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
