import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { detectLanguage, isLanguage, type Language } from './detect';
import enCommon from './locales/en/common.json';
import zhCommon from './locales/zh-TW/common.json';

export { SUPPORTED_LANGUAGES, type Language } from './detect';

export const resources = {
  en: { common: enCommon },
  'zh-TW': { common: zhCommon },
} as const;

/** Where the language the user picked is kept (a preference, not a credential). */
export const LANGUAGE_KEY = 'botyard.language';

/** The language the user picked on this device, if any. */
export function storedLanguage(): Language | null {
  try {
    const v = window.localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(v) ? v : null;
  } catch {
    return null;
  }
}

void i18n.use(initReactI18next).init({
  resources,
  // The user's pick wins; otherwise the browser's preferences decide.
  lng: storedLanguage() ?? detectLanguage(navigator.languages),
  fallbackLng: 'en',
  defaultNS: 'common',
  ns: Object.keys(resources.en),
  interpolation: { escapeValue: false },
});

document.documentElement.lang = i18n.language;
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});

/** Switches the UI language. */
export function setLanguage(lang: Language): void {
  void i18n.changeLanguage(lang);
}

export default i18n;
