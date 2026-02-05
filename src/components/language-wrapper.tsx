'use client';

import { useLanguage } from '@/context/language-context';
import { useEffect } from 'react';

export function LanguageWrapper({ children }: { children: React.ReactNode }) {
  const { language } = useLanguage();

  useEffect(() => {
    const dir = ['fa', 'ar'].includes(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language]);

  return <>{children}</>;
}
