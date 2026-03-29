import { createContext, useContext, useState, useCallback } from 'react';
import en from '../locales/en.json';
import ar from '../locales/ar.json';
import fr from '../locales/fr.json';

const translations = { en, ar, fr };

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('lang') || 'en');

  const changeLang = useCallback((newLang) => {
    setLang(newLang);
    localStorage.setItem('lang', newLang);
    document.documentElement.dir = newLang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = newLang;
  }, []);

  const t = useCallback(
    (key, params = {}) => {
      const keys = key.split('.');
      let value = translations[lang];

      for (const k of keys) {
        if (value && typeof value === 'object') {
          value = value[k];
        } else {
          value = undefined;
          break;
        }
      }

      if (value === undefined) {
        // Fallback to English
        let fallback = translations.en;
        for (const k of keys) {
          if (fallback && typeof fallback === 'object') {
            fallback = fallback[k];
          } else {
            return key;
          }
        }
        value = fallback;
      }

      if (typeof value !== 'string') return key;

      // Replace {{param}} placeholders
      return value.replace(/\{\{(\w+)\}\}/g, (_, paramName) => {
        return params[paramName] !== undefined ? params[paramName] : `{{${paramName}}}`;
      });
    },
    [lang]
  );

  const isRTL = lang === 'ar';

  return (
    <LanguageContext.Provider value={{ lang, changeLang, t, isRTL }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within LanguageProvider');
  return context;
}
