import { bs } from "./bs";
import { de } from "./de";
import { en, type MessageKey } from "./en";

export { type MessageKey } from "./en";

export const languageNames = {
  en: "English",
  bs: "Bosanski",
  de: "Deutsch",
} as const;

export type Locale = keyof typeof languageNames;
export const defaultLocale: Locale = "en";
export const locales = Object.keys(languageNames) as Locale[];

const messages = { en, bs, de };
const regionalLocales: Record<Locale, string> = { en: "en-US", bs: "bs-BA", de: "de-DE" };

type MessageValues = Record<string, string | number>;
export type Translate = (key: MessageKey, values?: MessageValues) => string;

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "bs" || value === "de";
}

export function createI18n(locale: Locale) {
  const regionalLocale = regionalLocales[locale];
  const number = new Intl.NumberFormat(regionalLocale);
  const t: Translate = (key, values) => {
    const message = messages[locale][key] ?? en[key];
    return message.replace(/\{(\w+)\}/g, (placeholder, token) => {
      const value = values?.[token];
      if (typeof value === "number") return number.format(value);
      return value ?? placeholder;
    });
  };

  return {
    locale,
    t,
    formatNumber: (value: number) => number.format(value),
    formatDate: (iso: string | undefined, options: Intl.DateTimeFormatOptions) => {
      if (!iso) return "";
      const date = new Date(iso);
      return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(regionalLocale, options);
    },
    count: (kind: "items" | "locations" | "photos", count: number) => {
      const isBosnianOne = count % 10 === 1 && count % 100 !== 11;
      const isBosnianFew = count % 10 >= 2 && count % 10 <= 4 &&
        (count % 100 < 12 || count % 100 > 14);
      const form = (locale === "bs" ? isBosnianOne : count === 1) ? "One"
        : locale === "bs" && isBosnianFew ? "Few" : "Other";
      return t(`${kind}Count${form}`, { count });
    },
  };
}

export const { t: english } = createI18n(defaultLocale);

// Keep the English error for diagnostics and translate it at the UI boundary.
export class LocalizedError extends Error {
  constructor(readonly key: MessageKey, readonly values?: MessageValues) {
    super(english(key, values));
  }
}

export function errorMessage(t: Translate, error: unknown, fallback: MessageKey) {
  if (error instanceof LocalizedError) return t(error.key, error.values);
  return t(fallback);
}
