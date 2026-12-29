import AsyncStorage from "@react-native-async-storage/async-storage";
import { isLocale, type Locale } from "./index";

export const LANGUAGE_STORAGE_KEY = "@wherezit_locale";

export async function readLanguagePreference(): Promise<Locale | null> {
  const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isLocale(saved) ? saved : null;
}

export async function writeLanguagePreference(locale: Locale): Promise<void> {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, locale);
}
