// src/middleware.ts
// SSR only: language from the subdomain (es.example.com → es), else SITE_LANG.
// Sets locals.lang and locals.apiUrl (languages.json), read by the SDK (src/api/pw/).
import type { MiddlewareHandler } from 'astro';
import languagesData from '@src/data/languages.json';

const languages = Object.fromEntries(
  languagesData.map(item => [item.code, { apiUrl: item.apiUrl }])
);
const defaultLang = process.env.SITE_LANG || languagesData[0].code;

export const onRequest: MiddlewareHandler = async (context, next) => {
  const isSSR = process.env.ASTRO_SSR === '1' || process.env.ASTRO_SSR === 'true';
  if (!isSSR) return next();

  const host =
    context.request.headers.get('x-forwarded-host') ||
    context.request.headers.get('host') ||
    context.url.hostname;

  const lang = Object.keys(languages).find(code => host.startsWith(`${code}.`)) ?? defaultLang;

  (context.locals as any).lang = lang;
  (context.locals as any).apiUrl = languages[lang]?.apiUrl;

  return next();
};
