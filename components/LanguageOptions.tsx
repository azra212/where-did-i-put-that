import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/theme";
import { languageNames, locales, type Locale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";

type Props = {
  selected?: Locale;
  theme: typeof Colors.light | typeof Colors.dark;
  onSelected?: () => void;
};

export default function LanguageOptions({ selected, theme, onSelected }: Props) {
  const { selectLanguage, t } = useI18n();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [failed, setFailed] = useState(false);

  const choose = async (locale: Locale) => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await selectLanguage(locale);
      onSelected?.();
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.options}>
      {locales.map((locale) => (
        <Pressable
          key={locale}
          accessibilityRole="radio"
          accessibilityLanguage={locale}
          accessibilityState={{ checked: locale === selected, disabled: saving }}
          disabled={saving}
          onPress={() => void choose(locale)}
          style={[styles.option, { backgroundColor: theme.card, borderColor: theme.border }]}
        >
          <Text style={[styles.label, { color: theme.textPrimary }]}>{languageNames[locale]}</Text>
          {locale === selected && <Ionicons name="checkmark" size={22} color={theme.brandPrimary} />}
        </Pressable>
      ))}
      {failed && (
        <Text accessibilityRole="alert" style={{ color: theme.danger }}>{t("languageSaveFailed")}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  options: { gap: 10 },
  option: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  label: { flex: 1, fontSize: 16, fontWeight: "600" },
});
