/**
 * ProcessWire website API: base fetch helpers.
 *
 * Env (.env):
 *   API_URL         website API, e.g. https://cms.ddev.site/api/example/
 *   CONTENT_SOURCE  api | local (local = JSON files in src/content/, see local.js)
 *   PW_ENV          dev = include hidden pages (only works against a development Core)
 *   PW_API_KEY      optional Bearer token, sent as Authorization header
 */
import { getLang, getLanguageData } from "../utility/util.js";
import { localFetch } from "./local.js";

const env = import.meta.env;

/** Content comes from JSON files in src/content/ instead of the API. */
export const isLocal = () => env.CONTENT_SOURCE === "local";

/**
 * API URL: from middleware (SSR, per language) or API_URL.
 * @example getApiUrl(Astro) // "https://cms.ddev.site/api/example/"
 */
export function getApiUrl(astro) {
  return astro?.locals?.apiUrl || env.API_URL;
}

/**
 * Language name the API knows for a site language code
 * (languages.json `apiLang`, e.g. en → "default"), else the code itself.
 * @example apiLang("en") // "default"
 */
export function apiLang(lang) {
  return getLanguageData(lang)?.apiLang ?? lang;
}

/**
 * Fetch from the API, or from src/content/ when CONTENT_SOURCE=local (same paths,
 * same JSON). Adds ?lang, auth and dev headers; throws on errors.
 * `path` is relative to API_URL or a full URL (e.g. an item's `api`).
 * @param {{ path?: string, astro?: any, lang?: string, query?: Record<string, any> } & RequestInit} options
 * @example
 * const res = await pwFetch({ path: "pages/", astro: Astro, query: { env: "dev" } });
 * const data = await res.json();
 */
export async function pwFetch({ path = "", astro, lang, query, headers, ...init } = {}) {
  const apiUrl = getApiUrl(astro).replace(/\/?$/, "/");
  const url = /^https?:\/\//.test(path) ? new URL(path) : new URL(path.replace(/^\/+/, ""), apiUrl);

  if (!url.searchParams.has("lang")) {
    url.searchParams.set("lang", apiLang(lang || getLang(astro)));
  }
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }

  const response = isLocal()
    ? localFetch(url, apiUrl)
    : await fetch(url, {
        ...init,
        headers: {
          Accept: "application/json",
          ...(env.PW_ENV === "dev" ? { Env: "dev" } : {}),
          ...(env.PW_API_KEY ? { Authorization: `Bearer ${env.PW_API_KEY}` } : {}),
          ...headers,
        },
      });

  if (!response.ok) {
    const error = new Error(`ProcessWire ${isLocal() ? "local content" : "API"} ${response.status}: ${url}`);
    error.status = response.status;
    throw error;
  }
  return response;
}

// Responses are cached for the whole build (static) or not at all (SSR).
const cache = new Map();
const useCache = !(env.ASTRO_SSR == 1 || env.ASTRO_SSR === "true");

/**
 * pwFetch + JSON. Returns null on 404; cached during static builds.
 * @example const menu = await pwGet({ path: "menus/main/", astro: Astro });
 */
export async function pwGet(options = {}) {
  const key = JSON.stringify([options.path, options.lang || getLang(options.astro), options.query, getApiUrl(options.astro)]);
  if (useCache && cache.has(key)) return cache.get(key);

  const promise = pwFetch(options)
    .then((res) => res.json())
    .catch((error) => {
      if (error.status === 404) return null;
      cache.delete(key);
      throw error;
    });

  if (useCache) cache.set(key, promise);
  return promise;
}
