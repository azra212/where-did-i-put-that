import { Alert, type AlertButton, type AlertOptions } from "react-native";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createI18n, defaultLocale, type Locale } from "./index";
import { readLanguagePreference, writeLanguagePreference } from "./preference";

type LanguageState =
  | { status: "loading" | "unavailable" | "choose" }
  | { status: "ready"; locale: Locale };

type LocaleContext = ReturnType<typeof createI18n> & {
  status: LanguageState["status"];
  alert: (title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) => void;
  rereadLanguage: () => Promise<void>;
  selectLanguage: (locale: Locale) => Promise<void>;
  useTemporaryEnglish: () => void;
};

const I18nContext = createContext<LocaleContext | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<LanguageState>({ status: "loading" });
  const rereadLanguage = useCallback(async () => {
    setLanguage({ status: "loading" });
    try {
      const locale = await readLanguagePreference();
      setLanguage(locale ? { status: "ready", locale } : { status: "choose" });
    } catch {
      setLanguage({ status: "unavailable" });
    }
  }, []);

  useEffect(() => { void rereadLanguage(); }, [rereadLanguage]);

  const selectLanguage = useCallback(async (locale: Locale) => {
    await writeLanguagePreference(locale);
    setLanguage({ status: "ready", locale });
  }, []);

  const useTemporaryEnglish = useCallback(() => {
    setLanguage({ status: "ready", locale: defaultLocale });
  }, []);

  const locale = language.status === "ready" ? language.locale : defaultLocale;
  const i18n = useMemo(() => createI18n(locale), [locale]);

  const alert = useCallback((title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) => {
    Alert.alert(title, message, buttons ?? [{ text: i18n.t("ok") }], options);
  }, [i18n]);

  return (
    <I18nContext.Provider value={{
      ...i18n, alert, status: language.status, rereadLanguage, selectLanguage, useTemporaryEnglish,
    }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n requires I18nProvider");
  return context;
}
