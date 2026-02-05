'use client';

import { createContext, useContext, useState, ReactNode, Dispatch, SetStateAction, useCallback } from 'react';
import fa from '@/locales/fa.json';
import en from '@/locales/en.json';
import ar from '@/locales/ar.json';
import tr from '@/locales/tr.json';
import ru from '@/locales/ru.json';

export type Language = 'fa' | 'en' | 'ar' | 'tr' | 'ru';

// Using `any` for simplicity as the JSON structure is deeply nested.
type Translation = any;

// A dictionary mapping each language to its loaded JSON translations.
const translations: Record<Language, Translation> = { fa, en, ar, tr, ru };

const localeMap: Record<Language, string> = {
  fa: 'fa-IR',
  en: 'en-US',
  ar: 'ar-EG',
  tr: 'tr-TR',
  ru: 'ru-RU',
};


interface LanguageContextType {
  language: Language;
  setLanguage: Dispatch<SetStateAction<Language>>;
  t: (key: string) => string;
  locale: string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('fa');
  const locale = localeMap[language];

  // The translation function now handles nested keys (e.g., 'parent.child.key')
  const t = useCallback((key: string): string => {
    try {
      // Split the key into parts
      const keys = key.split('.');
      // Start from the top-level dictionary for the current language
      let result = translations[language];
      // Traverse the nested objects
      for (const k of keys) {
        result = result?.[k];
        // If at any point the path is invalid, break and return the original key
        if (result === undefined) {
          return key;
        }
      }
      // Ensure the final result is a string, otherwise return the key
      return typeof result === 'string' ? result : key;
    } catch (error) {
        console.error(`Translation key error: ${key}`, error);
        return key;
    }
  }, [language]);


  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, locale }}>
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
