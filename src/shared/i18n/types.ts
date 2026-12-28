export type AppLocale = "pt-BR" | "en-US";

export const DEFAULT_LOCALE: AppLocale = "pt-BR";

export function isSupportedLocale(value: unknown): value is AppLocale {
  return value === "pt-BR" || value === "en-US";
}
