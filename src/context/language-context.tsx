'use client';

import { createContext, useContext, useState, ReactNode, useCallback, useEffect } from 'react';
import fa from '@/locales/fa.json';
import en from '@/locales/en.json';
import ar from '@/locales/ar.json';
import tr from '@/locales/tr.json';
import ru from '@/locales/ru.json';
import de from '@/locales/de.json';
import uk from '@/locales/uk.json';

export type Language = 'fa' | 'en' | 'ar' | 'tr' | 'ru' | 'de' | 'uk';
export type Currency = 'toman' | 'lira' | 'usd' | 'eur' | 'aed' | 'rub';

// Exchange rates relative to 1 USD (Approximate official/market rates)
const EXCHANGE_RATES: Record<string, number> = {
  usd: 1,
  eur: 0.92,
  lira: 34.5,
  aed: 3.67,
  rub: 98.0,
  toman: 70000,
};

type Translation = any;

const translations: Record<Language, Translation> = { fa, en, ar, tr, ru, de, uk };

const localeMap: Record<Language, string> = {
  fa: 'fa-IR',
  en: 'en-US',
  ar: 'ar-EG',
  tr: 'tr-TR',
  ru: 'ru-RU',
  de: 'de-DE',
  uk: 'uk-UA',
};

const SUPPORTED_LANGUAGES: Language[] = ['fa', 'en', 'ar', 'tr', 'ru', 'de', 'uk'];
const LANG_STORAGE_KEY = 'makanx-preferred-language';
const CURRENCY_STORAGE_KEY = 'makanx-preferred-currency';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  preferredCurrency: Currency | 'original';
  setPreferredCurrency: (currency: Currency | 'original') => void;
  t: (key: string) => string;
  locale: string;
  formatPrice: (price: number, originalCurrency: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('fa');
  const [preferredCurrency, setPreferredCurrencyState] = useState<Currency | 'original'>('original');
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    const savedLanguage = localStorage.getItem(LANG_STORAGE_KEY) as Language;
    const savedCurrency = localStorage.getItem(CURRENCY_STORAGE_KEY) as Currency | 'original';
    
    if (savedLanguage && SUPPORTED_LANGUAGES.includes(savedLanguage)) {
      setLanguageState(savedLanguage);
    } else {
      const browserLang = navigator.language.split('-')[0] as Language;
      if (SUPPORTED_LANGUAGES.includes(browserLang)) {
        setLanguageState(browserLang);
      } else {
        setLanguageState('fa');
      }
    }

    if (savedCurrency) {
      setPreferredCurrencyState(savedCurrency);
    }

    setIsInitialized(true);
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  }, []);

  const setPreferredCurrency = useCallback((currency: Currency | 'original') => {
    setPreferredCurrencyState(currency);
    localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
  }, []);

  const locale = localeMap[language];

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

  const formatPrice = useCallback((price: number, originalCurrency: string) => {
    if (!price) return t('property_card.negotiable');
    
    const currencyToUse = (preferredCurrency === 'original' || !preferredCurrency) 
      ? originalCurrency 
      : preferredCurrency;

    let finalPrice = price;
    
    // If conversion is needed
    if (preferredCurrency !== 'original' && originalCurrency !== preferredCurrency && EXCHANGE_RATES[originalCurrency] && EXCHANGE_RATES[preferredCurrency]) {
      const priceInUSD = price / EXCHANGE_RATES[originalCurrency];
      finalPrice = priceInUSD * EXCHANGE_RATES[preferredCurrency];
    }

    const formattedNumber = new Intl.NumberFormat(locale).format(Math.round(finalPrice));
    const currencyLabel = t(`currencies.${currencyToUse}`);
    
    return `${formattedNumber} ${currencyLabel}`.trim();
  }, [preferredCurrency, locale, t]);

  if (!isInitialized) {
    return <div className="min-h-screen bg-background" />;
  }

  return (
    <LanguageContext.Provider value={{ 
      language, 
      setLanguage, 
      preferredCurrency, 
      setPreferredCurrency, 
      t, 
      locale,
      formatPrice 
    }}>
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
