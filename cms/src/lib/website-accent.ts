import { useLayoutEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { useParams } from "@tanstack/react-router"

import { websitesQueryOptions } from "@/lib/cms"

/**
 * The open website's accent color (its `accent_color` in ProcessWire) as the theme's `--brand`;
 * without one, and outside `/$site/…`, the network's accent (src/themes/README.md). Set on
 * <html>, so dialogs and menus in portals follow. Read from the list of websites, which the app
 * layout waits for: the color is there before the first paint of the app, no flash.
 */
export function useWebsiteAccent() {
  const { site } = useParams({ strict: false }) as { site?: string }
  const { data: websites } = useQuery(websitesQueryOptions)
  const accentColor = websites?.find((website) => website.name === site)?.accentColor ?? ""

  useLayoutEffect(() => {
    if (!accentColor) return
    const { style } = document.documentElement
    style.setProperty("--brand", accentColor)
    // A theme's own accent for dark backgrounds gives way: derived from this color instead
    style.setProperty("--brand-on-dark", "initial")
    return () => {
      style.removeProperty("--brand")
      style.removeProperty("--brand-on-dark")
    }
  }, [accentColor])
}
