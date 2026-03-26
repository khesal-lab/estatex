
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

// Default/Fallback Exchange rates relative to 1 USD
const FALLBACK_EXCHANGE_RATES: Record<string, number> = {
  usd: 1,
  eur: 0.94,
  lira: 34.5,
  aed: 3.67,
  rub: 98.0,
  toman: 70000, // Market estimate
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
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>(FALLBACK_EXCHANGE_RATES);
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize language and currency from local storage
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

  // Fetch live exchange rates from a reliable source
  useEffect(() => {
    const fetchLiveRates = async () => {
      try {
        const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
        const data = await response.json();
        
        if (data && data.rates) {
          // Map external codes to internal app currency keys
          const liveRates: Record<string, number> = {
            usd: 1,
            eur: data.rates.EUR || FALLBACK_EXCHANGE_RATES.eur,
            lira: data.rates.TRY || FALLBACK_EXCHANGE_RATES.lira,
            aed: data.rates.AED || FALLBACK_EXCHANGE_RATES.aed,
            rub: data.rates.RUB || FALLBACK_EXCHANGE_RATES.rub,
          };

          // Special handling for Toman (since standard APIs return official IRR which is different from market Toman)
          // 1 Toman = 10 Rials. Standard IRR is usually the official rate (~42,000).
          // Market rate is usually significantly higher (~700,000 IRR / ~70,000 Toman).
          if (data.rates.IRR && data.rates.IRR > 400000) {
             // If IRR seems to be market rate (> 400k), use it
             liveRates.toman = data.rates.IRR / 10;
          } else {
             // Fallback to our reliable market estimate if API only returns official rate
             liveRates.toman = FALLBACK_EXCHANGE_RATES.toman;
          }

          setExchangeRates(liveRates);
          console.log("[MakanX] Live exchange rates synchronized.");
        }
      } catch (error) {
        console.warn("[MakanX] Could not fetch live rates, using fallback values.", error);
      }
    };

    fetchLiveRates();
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
    
    // If conversion is needed and rates are available
    if (preferredCurrency !== 'original' && originalCurrency !== preferredCurrency && exchangeRates[originalCurrency] && exchangeRates[preferredCurrency]) {
      const priceInUSD = price / exchangeRates[originalCurrency];
      finalPrice = priceInUSD * exchangeRates[preferredCurrency];
    }

    const formattedNumber = new Intl.NumberFormat(locale).format(Math.round(finalPrice));
    const currencyLabel = t(`currencies.${currencyToUse}`);
    
    return `${formattedNumber} ${currencyLabel}`.trim();
  }, [preferredCurrency, locale, t, exchangeRates]);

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
