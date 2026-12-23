import React, { createContext, useContext, useState, useEffect } from 'react';
import { Language, SUPPORTED_LANGUAGES, LanguageOption } from './types';
import { ru } from './locales/ru';
import { az } from './locales/az';
import { tr } from './locales/tr';
import { en } from './locales/en';

export type TranslationKey = keyof typeof ru;

const translations: Record<Language, typeof ru> = {
  ru,
  az,
  tr,
  en,
};

/** A text in any of the languages (the driver sheets have their own language) */
export function translate(language: Language, key: string, params?: Record<string, string | number>): string {
  const dict = (translations[language] || translations.ru) as Record<string, string>;
  let text = dict[key] || (translations.ru as Record<string, string>)[key] || key;
  if (params) for (const [name, val] of Object.entries(params)) text = text.split(`{${name}}`).join(String(val));
  return text;
}

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  languages: LanguageOption[];
  currentLanguageOption: LanguageOption;
}

const I18nContext = createContext<I18nContextType | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('app_language') as Language;
      if (saved && (saved === 'ru' || saved === 'az' || saved === 'tr' || saved === 'en')) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'ru'; // Default to Russian as requested
  });

  // the browser needs the language for the capital İ of Azerbaijani and Turkish, for hyphens and for reading aloud
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('app_language', lang);
    } catch {
      // ignore
    }
  };

  const t = (key: string, params?: Record<string, string | number>): string => translate(language, key, params);

  const currentLanguageOption = SUPPORTED_LANGUAGES.find(l => l.code === language) || SUPPORTED_LANGUAGES[0];

  return (
    <I18nContext.Provider
      value={{
        language,
        setLanguage,
        t,
        languages: SUPPORTED_LANGUAGES,
        currentLanguageOption,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export const useTranslation = () => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useTranslation must be used within an I18nProvider');
  }
  return context;
};
