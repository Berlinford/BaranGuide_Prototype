import { useTranslation } from "react-i18next";
import { Pressable, Text, View } from "react-native";
import { setLanguage } from "../lib/i18n";

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  const option = (code: "en" | "fil", label: string) => {
    const active = i18n.language === code;
    return (
      <Pressable
        onPress={() => setLanguage(code)}
        style={{
          flex: 1,
          paddingVertical: 12,
          borderRadius: 14,
          alignItems: "center",
          backgroundColor: active ? "#3B2300" : "#FFF1C7",
          borderWidth: 1,
          borderColor: "#3B2300",
        }}
      >
        <Text style={{ fontFamily: "REM_BOLD", color: active ? "#FFF1C7" : "#3B2300" }}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={{ marginVertical: 12 }}>
      <Text style={{ fontFamily: "REM_BOLD", color: "#3B2300", marginBottom: 8 }}>
        {t("settings.language")}
      </Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {option("en", "English")}
        {option("fil", "Filipino")}
      </View>
    </View>
  );
}