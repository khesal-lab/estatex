'use client';

import { useUser } from '@/firebase/provider';

const ADMIN_EMAIL = 'sedmohammad@gmail.com';

export function useAdmin() {
  const { user, isUserLoading } = useUser();

  const isAdmin = !isUserLoading && !!user && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  return { isAdmin, isUserLoading };
}
