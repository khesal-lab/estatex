'use client';

import { createContext, useContext, useState, ReactNode, Dispatch, SetStateAction, useCallback } from 'react';
import fa from '@/locales/fa.json';
import en from '@/locales/en.json';
import ar from '@/locales/ar.json';
import tr from '@/locales/tr.json';
import ru from '@/locales/ru.json';

export type Language = 'fa' | 'en' | 'ar' | 'tr' | 'ru';

// Define the type for a single translation file's structure.
// Using Record<string, string> is simple and flexible.
type Translation = Record<string, string>;

// A dictionary mapping each language to its loaded JSON translations.
const translations: Record<Language, Translation> = { fa, en, ar, tr, ru };

interface LanguageContextType {
  language: Language;
  setLanguage: Dispatch<SetStateAction<Language>>;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('fa');

  // useCallback is used to memoize the translation function.
  // It will only be recreated if the 'language' state changes.
  const t = useCallback((key: string): string => {
    // Falls back to the key itself if a translation is not found.
    return translations[language]?.[key] || key;
  }, [language]);


  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
