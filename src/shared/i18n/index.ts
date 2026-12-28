import { enUS } from "./locales/enUS";
import { ptBR } from "./locales/ptBR";
import { DEFAULT_LOCALE, isSupportedLocale } from "./types";

import type { TranslationDictionary } from "./locales/ptBR";
import type { AppLocale } from "./types";

const TRANSLATIONS_BY_LOCALE: Record<AppLocale, TranslationDictionary> = {
  "pt-BR": ptBR,
  "en-US": enUS,
};

export function getTranslations(locale: AppLocale = DEFAULT_LOCALE): TranslationDictionary {
  return TRANSLATIONS_BY_LOCALE[locale];
}

export { DEFAULT_LOCALE, isSupportedLocale };
export type { AppLocale, TranslationDictionary };
