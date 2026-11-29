import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import fil from "./fil.json";

const KEY = "app_language";

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fil: { translation: fil } },
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

// use the saved choice, otherwise the phone's language
AsyncStorage.getItem(KEY).then((saved) => {
  const device = Localization.getLocales()[0]?.languageCode;
  const lang = saved ?? (device === "fil" || device === "tl" ? "fil" : "en");
  i18n.changeLanguage(lang);
});

export async function setLanguage(lang: "en" | "fil") {
  await AsyncStorage.setItem(KEY, lang);
  await i18n.changeLanguage(lang);
}

export default i18n;