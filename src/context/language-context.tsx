'use client';

import { createContext, useContext, useState, ReactNode, Dispatch, SetStateAction, useCallback, useEffect } from 'react';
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

const SUPPORTED_LANGUAGES: Language[] = ['fa', 'en', 'ar', 'tr', 'ru'];
const STORAGE_KEY = 'makanx-preferred-language';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
  locale: string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('fa');
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize language preference
  useEffect(() => {
    const savedLanguage = localStorage.getItem(STORAGE_KEY) as Language;
    
    if (savedLanguage && SUPPORTED_LANGUAGES.includes(savedLanguage)) {
      setLanguageState(savedLanguage);
    } else {
      // Auto-detect from browser
      const browserLang = navigator.language.split('-')[0] as Language;
      if (SUPPORTED_LANGUAGES.includes(browserLang)) {
        setLanguageState(browserLang);
      } else {
        setLanguageState('fa'); // Default fallback
      }
    }
    setIsInitialized(true);
  }, []);

  // Custom setLanguage that persists to localStorage
  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem(STORAGE_KEY, lang);
  }, []);

  const locale = localeMap[language];

  // The translation function now handles nested keys (e.g., 'parent.child.key')
  const t = useCallback((key: string): string => {
    try {
      const keys = key.split('.');
      let result = translations[language];
      for (const k of keys) {
        result = result?.[k];
        if (result === undefined) {
          return key;
        }
      }
      return typeof result === 'string' ? result : key;
    } catch (error) {
        console.error(`Translation key error: ${key}`, error);
        return key;
    }
  }, [language]);

  // Prevent flicker during initial detection (optional, but cleaner)
  if (!isInitialized) {
    return <div className="min-h-screen bg-background" />;
  }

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
