import { enUS, fr } from "date-fns/locale";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import frMessages from "./fr.json";

export const LANGUAGES = ["fr", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

i18n.use(initReactI18next).init({
  resources: { fr: { translation: frMessages }, en: { translation: en } },
  lng: "fr",
  fallbackLng: "fr",
  interpolation: { escapeValue: false },
});

export function dateLocale() {
  return i18n.language === "en" ? enUS : fr;
}

export default i18n;
