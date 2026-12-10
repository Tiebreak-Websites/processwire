import i18nData from "/src/data/i18n.json";
import languages from "/src/data/languages.json";

export function getLang(astro) {
  if (astro?.locals?.lang) {
    return astro.locals.lang;
  }
  return import.meta.env.SITE_LANG || 'en';
}

export function i18n(key, s = "", language = null) {
  // if language is null, and s is a valid language code, use it as the language
  // this way we can skip s eg: i18n("welcome_message", "fr") instead of i18n("welcome_message", null, "fr")
  if (!language && s && languages.some((l) => l.code === s)) {
    language = s;
  }

  const lang = language || import.meta.env.SITE_LANG || "en";
  const data = i18nData[lang] || i18nData["en"];

  if (!key) return data;
  let string = data[key] || key;
  string = string.replace(/\\n/g, '\n').replace(/{s}/g, s || '');
  return string;
}

export function getLanguageData(lang = "en") {
  const data = languages.find((l) => l.code === lang) || languages[0];
  return data;
}


export function decodeAmpEntities(value) {
  if (typeof value === "string") {
    return value.replace(/&amp;/g, "&");
  }
  if (Array.isArray(value)) {
    return value.map(decodeAmpEntities);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, val]) => [key, decodeAmpEntities(val)]),
    );
  }
  return value;
}