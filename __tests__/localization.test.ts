import { jsx } from "react/jsx-runtime";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, createElement, useState, type ReactElement } from "react";
import RootLayout from "../app/_layout";
import { categoryLabel } from "../lib/categories";
import { createI18n } from "../lib/i18n";
import { en } from "../lib/i18n/en";
import { bs } from "../lib/i18n/bs";
import { de } from "../lib/i18n/de";
import { I18nProvider, useI18n } from "../lib/i18n/provider";
import { LANGUAGE_STORAGE_KEY, readLanguagePreference } from "../lib/i18n/preference";
import { initDb } from "../lib/db";
import { validateBackup } from "../lib/backupService";

interface TestNode {
  children: (TestNode | string)[];
  props: Record<string, unknown>;
  findAllByType(type: string): TestNode[];
}

const { create } = require("react-test-renderer") as {
  create(element: ReactElement): { root: TestNode; unmount(): void };
};

jest.mock("../global.css", () => ({}));
jest.mock("react-native", () => ({
  Alert: { alert: jest.fn() },
  Button: "Button",
  Pressable: "Pressable",
  ScrollView: "ScrollView",
  Text: "Text",
  View: "View",
  Platform: { OS: "android" },
  StyleSheet: { create: (styles: unknown) => styles },
}));
jest.mock("@/hooks/use-color-scheme", () => ({ useColorScheme: () => "light" }));
jest.mock("@/lib/authService", () => ({ AuthProvider: ({ children }: { children: unknown }) => children }));
jest.mock("@/lib/entitlements", () => ({ EntitlementProvider: ({ children }: { children: unknown }) => children }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: "Icon" }));
jest.mock("expo-router", () => ({
  Stack: Object.assign(({ children }: { children: unknown }) => children, { Screen: () => null }),
}));
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: jest.fn() }));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(undefined),
  hideAsync: jest.fn().mockResolvedValue(undefined),
  setOptions: jest.fn(),
}));
jest.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: "View" },
  FadeIn: { duration: jest.fn() },
}));
jest.mock("@react-navigation/native", () => ({
  DarkTheme: { colors: { background: "black", text: "white" } },
  DefaultTheme: { colors: { background: "white", text: "black" } },
  ThemeProvider: ({ children }: { children: unknown }) => children,
}));

const getItem = jest.mocked(AsyncStorage.getItem);
const setItem = jest.mocked(AsyncStorage.setItem);
const initializeInventory = jest.mocked(initDb);
let mounted: ReturnType<typeof create> | undefined;

async function mount(element: ReactElement) {
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(element); });
  mounted = tree;
  return tree.root;
}

function textOf(node: TestNode | string): string {
  if (typeof node === "string") return node;
  return node.children.map(textOf).join("");
}

beforeAll(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); });
afterAll(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: undefined }); });
afterEach(async () => {
  if (mounted) await act(async () => { mounted?.unmount(); });
  mounted = undefined;
});
beforeEach(() => {
  jest.clearAllMocks();
  getItem.mockResolvedValue(null);
  setItem.mockResolvedValue(undefined);
  initializeInventory.mockResolvedValue({ hasSeparateLegacyDatabase: false });
});

describe("language selection", () => {
  it("shows the English chooser at the app entry point before initializing inventory", async () => {
    const root = await mount(createElement(RootLayout));
    expect(textOf(root)).toContain("Choose your language");
    expect(root.findAllByType("Pressable").map(textOf)).toEqual(["English", "Bosanski", "Deutsch"]);
    expect(initializeInventory).not.toHaveBeenCalled();

    let saved: string | null = null;
    setItem.mockImplementation(async (key, value) => { if (key === LANGUAGE_STORAGE_KEY) saved = value; });
    getItem.mockImplementation(async () => saved);
    const option = root.findAllByType("Pressable").find((node) => textOf(node) === "Bosanski");
    await act(async () => { await (option!.props.onPress as () => Promise<void>)(); });

    expect(setItem).toHaveBeenCalledWith(LANGUAGE_STORAGE_KEY, "bs");
    expect(initializeInventory).toHaveBeenCalledWith("bs");
    expect(textOf(root)).not.toContain("Choose your language");
    await act(async () => { mounted?.unmount(); });
    const restarted = await mount(createElement(RootLayout));
    expect(textOf(restarted)).not.toContain("Choose your language");
    expect(initializeInventory).toHaveBeenCalledTimes(2);
  });

  it("asks again if a stored locale is unsupported", async () => {
    getItem.mockResolvedValue("unsupported");
    const root = await mount(createElement(RootLayout));
    expect(textOf(root)).toContain("Choose your language");
    expect(initializeInventory).not.toHaveBeenCalled();
  });

  it("keeps the chooser and permits another attempt if saving fails", async () => {
    setItem.mockRejectedValueOnce(new Error("unavailable"));
    const root = await mount(createElement(RootLayout));
    const selectGerman = root.findAllByType("Pressable").find((node) => textOf(node) === "Deutsch");
    await act(async () => { await (selectGerman!.props.onPress as () => Promise<void>)(); });
    expect(textOf(root)).toContain(en.languageSaveFailed);
    expect(initializeInventory).not.toHaveBeenCalled();

    await act(async () => { await (selectGerman!.props.onPress as () => Promise<void>)(); });
    expect(initializeInventory).toHaveBeenCalledWith("de");
  });

  it("lets an existing user open inventory in English if the preference store cannot be read", async () => {
    getItem.mockRejectedValueOnce(new Error("storage unavailable"));
    const root = await mount(createElement(RootLayout));
    const continueButton = root.findAllByType("Button").find((node) => node.props.title === en.continueEnglish);
    await act(async () => { (continueButton!.props.onPress as () => void)(); });
    expect(initializeInventory).toHaveBeenCalledWith("en");
    expect(setItem).not.toHaveBeenCalled();
  });

  it("switches the running app immediately without remounting inventory state", async () => {
    getItem.mockResolvedValue("bs");
    function InventoryProbe() {
      const { t, selectLanguage } = useI18n();
      const [draft, setDraft] = useState("Existing inventory name");
      return createElement("View", null,
        createElement("Text", null, t("settings")),
        createElement("Text", null, draft),
        createElement("Pressable", { onPress: () => setDraft("Unsubmitted draft") }),
        createElement("Pressable", { onPress: () => selectLanguage("de") }),
      );
    }

    const root = await mount(jsx(I18nProvider, { children: createElement(InventoryProbe) }));
    const [edit, switchLocale] = root.findAllByType("Pressable");
    await act(async () => { (edit.props.onPress as () => void)(); });
    expect(textOf(root)).toContain("Postavke");
    await act(async () => { await (switchLocale.props.onPress as () => Promise<void>)(); });
    expect(textOf(root)).toContain("Einstellungen");
    expect(textOf(root)).toContain("Unsubmitted draft");
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith(LANGUAGE_STORAGE_KEY, "de");
  });

  it.each(["en", "bs", "de"] as const)("round-trips the supported %s preference", async (locale) => {
    getItem.mockResolvedValue(locale);
    await expect(readLanguagePreference()).resolves.toBe(locale);
    expect(getItem).toHaveBeenCalledWith(LANGUAGE_STORAGE_KEY);
  });
});

describe("language catalogs", () => {
  it.each([["Bosnian", bs], ["German", de]] as const)("%s has English key and placeholder parity", (_, catalog) => {
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(en).sort());
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(catalog[key].trim()).not.toBe("");
      expect({ key, placeholders: placeholders(catalog[key]) }).toEqual({ key, placeholders: placeholders(en[key]) });
    }
  });

  it("formats Bosnian plural counts, locale-specific dates and numbers, and preserves user text", () => {
    const bosnian = createI18n("bs");
    const german = createI18n("de");
    const english = createI18n("en");
    expect([1, 2, 11, 22, 44, 101].map((n) => bosnian.count("photos", n))).toEqual([
      "1 fotografija", "2 fotografije", "11 fotografija", "22 fotografije", "44 fotografije", "101 fotografija",
    ]);
    expect(german.count("items", 2000)).toBe("2.000 Gegenstände");
    expect(english.formatNumber(1234.56)).toBe("1,234.56");
    expect(german.formatNumber(1234.56)).toBe("1.234,56");
    const date = "2025-05-06T12:00:00.000Z";
    const options = { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" } as const;
    expect(english.formatDate(date, options)).toBe("May 6, 2025");
    expect(german.formatDate(date, options)).toBe("6. Mai 2025");
    expect(german.formatDate("invalid", options)).toBe("");
    expect(categoryLabel(german.t, "Keepsakes")).toBe("Erinnerungsstücke");
    expect(categoryLabel(german.t, "Mamina stara kutija")).toBe("Mamina stara kutija");
    expect(german.t("deleteItemPrompt", { name: "Čaj {value}" })).toContain("Čaj {value}");
  });

  it.each(["en", "bs", "de"] as const)("localizes invalid category definitions in %s", (locale) => {
    const { t } = createI18n(locale);
    const malformed = { formatVersion: 2, locations: [], items: [], personalCategories: ["Travel", "travel"] };
    expect(validateBackup(malformed, t)).toMatchObject({
      isValid: false,
      error: t("backupInvalidCategories"),
    });
  });

  it("shows a localized backup validation error without changing English service callers", () => {
    expect(validateBackup({ formatVersion: 3 }).error).toContain("Unsupported backup version");
    expect(validateBackup({ formatVersion: 3 }, createI18n("de").t).error).toContain("Version der Sicherung (3)");
  });
});
