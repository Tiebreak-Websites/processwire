import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { useMatches, useSearch } from "@tanstack/react-router"

import { useCurrentWebsite, type Website } from "@/lib/cms"
import { languagesQueryOptions, type Language } from "@/lib/pw"

/**
 * The language being edited: one choice for the whole website (the language switch in the top
 * bar), kept in the URL as `?lang=es` so it stays while moving between screens and on reload.
 * Multi-language fields show this language's value; the website's default language when there
 * is no `?lang` or it isn't one of the website's.
 */
export type EditLanguage = {
  /** The language being edited */
  language: Language
  /** The website's languages, default first */
  languages: Language[]
  /** Editing the website's default language */
  isDefault: boolean
}

/**
 * The website whose languages are edited: the current one, or on a sample screen of the UI kit
 * its sample website (`sampleWebsite` from the route's loader), so the language switch works
 * there. Only languages: the sidebar and other parts of the app still see no website.
 */
function useLanguageWebsite(): Website | null {
  const website = useCurrentWebsite()
  const sample = useMatches({
    select: (matches) => matches.map((match) => (match.loaderData as { sampleWebsite?: Website } | undefined)?.sampleWebsite).find(Boolean) ?? null,
  })
  return website ?? sample
}

/** The website's languages as Language objects (names from `/api/me/websites/`, titles from JsonApi), default first */
export function useWebsiteLanguages(names?: string[]): Language[] {
  const website = useLanguageWebsite()
  const { data: all = [] } = useQuery(languagesQueryOptions)
  const list = names ?? website?.languages
  return useMemo(() => {
    const byName = new Map(all.map((l) => [l.name, l]))
    const out = (list ?? []).flatMap((name) => (byName.has(name) ? [byName.get(name)!] : []))
    return out.length ? out : all
  }, [list, all])
}

/** The language being edited on the current website, or null outside a website or with one language */
export function useEditLanguage(): EditLanguage | null {
  const website = useLanguageWebsite()
  const languages = useWebsiteLanguages()
  const { lang } = useSearch({ strict: false }) as { lang?: string }
  return useMemo(() => {
    // Screens of no website (Account) edit no content: no language to choose
    if (!website || languages.length < 2) return null
    const language = languages.find((l) => l.name === lang) ?? languages[0]
    return { language, languages, isDefault: language === languages[0] }
  }, [website, languages, lang])
}

/** Plain text of a value for hints and summaries: tags removed, spaces collapsed */
export const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
