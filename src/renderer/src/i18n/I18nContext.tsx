import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { formatLocalizedErrorMessage, getUserErrorMessage } from "@shared/errors";
import { DEFAULT_LOCALE, getTranslations, isSupportedLocale } from "@shared/i18n";

import type { ReactNode } from "react";
import type { AppErrorCode, NoParamAppErrorCode } from "@shared/errors";
import type { AppLocale, TranslationDictionary } from "@shared/i18n";

const LOCALE_STORAGE_KEY = "localfish.locale";

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  t: TranslationDictionary;
  resolveErrorMessage: (error: unknown, fallbackCode: NoParamAppErrorCode) => string;
  resolveErrorCodeMessage: (code: AppErrorCode, params?: Record<string, unknown>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  t: getTranslations(DEFAULT_LOCALE),
  resolveErrorMessage: (error, fallbackCode) => getUserErrorMessage(error, fallbackCode, DEFAULT_LOCALE),
  resolveErrorCodeMessage: (code, params) => formatLocalizedErrorMessage(DEFAULT_LOCALE, code, params),
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(readInitialLocale);

  const setLocale = useCallback((nextLocale: AppLocale) => {
    setLocaleState(nextLocale);
    persistLocale(nextLocale);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const value = useMemo<I18nContextValue>(() => {
    const t = getTranslations(locale);
    return {
      locale,
      setLocale,
      t,
      resolveErrorMessage: (error, fallbackCode) => getUserErrorMessage(error, fallbackCode, locale),
      resolveErrorCodeMessage: (code, params) => formatLocalizedErrorMessage(locale, code, params),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

function readInitialLocale(): AppLocale {
  try {
    const storedLocale = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isSupportedLocale(storedLocale)) {
      return storedLocale;
    }
  } catch {}

  return DEFAULT_LOCALE;
}

function persistLocale(locale: AppLocale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {}
}
