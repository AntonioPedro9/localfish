import { memo } from "react";

import { isSupportedLocale } from "@shared/i18n";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/ToggleGroup";
import { Tooltip } from "@/components/ui/Tooltip";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

import type { ReactNode } from "react";
import type { AppLocale } from "@shared/i18n";

interface LanguageToggleProps {
  className?: string;
}

interface LanguageOption {
  locale: AppLocale;
  shortLabel: string;
}

const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { locale: "pt-BR", shortLabel: "PT" },
  { locale: "en-US", shortLabel: "EN" },
];

export const LanguageToggle = memo(function LanguageToggle({ className }: LanguageToggleProps) {
  const { locale, setLocale, t } = useI18n();

  const handleValueChange = (nextLocale: string) => {
    if (isSupportedLocale(nextLocale)) {
      setLocale(nextLocale);
    }
  };

  return (
    <ToggleGroup
      type="single"
      value={locale}
      onValueChange={handleValueChange}
      aria-label={t.common.languageSelectorLabel}
      className={cn("select-none gap-0 rounded-md bg-card shadow-sm", className)}
    >
      {LANGUAGE_OPTIONS.map((option) => {
        const actionLabel = option.locale === "pt-BR" ? t.common.switchToPortuguese : t.common.switchToEnglish;

        return (
          <Tooltip key={option.locale} content={actionLabel} side="bottom">
            <ToggleGroupItem
              value={option.locale}
              aria-label={actionLabel}
              className="border-border-subtle text-muted-foreground first:rounded-r-none last:rounded-l-none last:border-l-0"
            >
              <LocaleFlagIcon locale={option.locale} />
              <span className="tracking-wide">{option.shortLabel}</span>
            </ToggleGroupItem>
          </Tooltip>
        );
      })}
    </ToggleGroup>
  );
});

function LocaleFlagIcon({ locale }: { locale: AppLocale }): ReactNode {
  if (locale === "pt-BR") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 18 12"
        className="h-3 w-4 shrink-0 rounded-[2px]"
        aria-hidden="true"
      >
        <rect width="18" height="12" fill="#009b3a" />
        <polygon points="9,1.4 16.2,6 9,10.6 1.8,6" fill="#ffdf00" />
        <circle cx="9" cy="6" r="2.7" fill="#002776" />
        <path d="M6.5 5.4c1.6-.5 3.6-.1 5.1.8" fill="none" stroke="#ffffff" strokeWidth="0.7" />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 18 12"
      className="h-3 w-4 shrink-0 rounded-[2px]"
      aria-hidden="true"
    >
      <rect width="18" height="12" fill="#ffffff" />
      <rect y="0" width="18" height="1.7" fill="#b22234" />
      <rect y="3.4" width="18" height="1.7" fill="#b22234" />
      <rect y="6.8" width="18" height="1.7" fill="#b22234" />
      <rect y="10.2" width="18" height="1.8" fill="#b22234" />
      <rect width="8.5" height="6.8" fill="#3c3b6e" />
      <g fill="#ffffff">
        <circle cx="2" cy="1.7" r="0.55" />
        <circle cx="4.25" cy="1.7" r="0.55" />
        <circle cx="6.5" cy="1.7" r="0.55" />
        <circle cx="3.1" cy="3.4" r="0.55" />
        <circle cx="5.4" cy="3.4" r="0.55" />
        <circle cx="2" cy="5.1" r="0.55" />
        <circle cx="4.25" cy="5.1" r="0.55" />
        <circle cx="6.5" cy="5.1" r="0.55" />
      </g>
    </svg>
  );
}
