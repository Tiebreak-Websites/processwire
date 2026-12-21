import { existsSync, readdirSync } from "node:fs"
import http from "node:http"
import https from "node:https"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv, type UserConfig } from "vite"

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

type NetworkSettings = { name: string; theme: string; accentColor: string; sidebarColor: string }

/**
 * The network settings on Core's home page (GET /api/cms/settings/): the brand name (its title),
 * theme, accent color and duo sidebar color chosen in the ProcessWire admin. Empty when not set
 * or when Core can't be reached (a first deploy): the build then uses VITE_CMS_NAME,
 * VITE_CMS_THEME, VITE_CMS_ACCENT and VITE_CMS_SIDEBAR. Tried `attempts`
 * times, a second apart: in DDEV the dev server starts before Core answers (404 or no
 * connection for a few seconds after `ddev start`).
 */
async function networkSettings(coreUrl: string, attempts: number): Promise<NetworkSettings> {
  const url = new URL("/api/cms/settings/", coreUrl)
  // DDEV's certificate isn't trusted inside its containers (the dev proxy doesn't check it either)
  const options: https.RequestOptions = {
    headers: { Accept: "application/json" },
    timeout: 5000,
    rejectUnauthorized: !/(^|\.)(ddev\.site|localhost)$/.test(url.hostname),
  }
  const read = () =>
    new Promise<string>((done, fail) => {
      const request = (url.protocol === "https:" ? https : http).get(url, options, (response) => {
        if (response.statusCode !== 200) {
          response.resume()
          return fail(new Error(`HTTP ${response.statusCode}`))
        }
        let data = ""
        response.setEncoding("utf8")
        response.on("data", (chunk: string) => (data += chunk))
        response.on("end", () => done(data))
      })
      request.on("timeout", () => request.destroy(new Error("timed out")))
      request.on("error", fail)
    })
  let error: unknown
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const json = JSON.parse(await read()) as Partial<NetworkSettings>
      return {
        name: typeof json.name === "string" ? json.name.trim() : "",
        theme: typeof json.theme === "string" ? json.theme.trim() : "",
        accentColor: typeof json.accentColor === "string" ? json.accentColor.trim() : "",
        sidebarColor: typeof json.sidebarColor === "string" ? json.sidebarColor.trim() : "",
      }
    } catch (e) {
      error = e
      if (attempt < attempts) await new Promise((wait) => setTimeout(wait, 1000))
    }
  }
  console.warn(`CMS settings: ${url.href} not read (${(error as Error).message}), using the VITE_CMS_* variables`)
  return { name: "", theme: "", accentColor: "", sidebarColor: "" }
}

// https://vite.dev/config/
export default defineConfig(async ({ command, mode }): Promise<UserConfig> => {
  // One .env for the whole project, in the project root (see .env.example). Only VITE_*
  // variables reach the browser; the rest is read here, on the dev server.
  const envDir = resolve(import.meta.dirname, "..")
  const env = loadEnv(mode, envDir, "")
  // Dev: requests to /api/ are proxied to Core, so the browser sees one origin and no CORS
  // setup is needed. Production: VITE_API_URL points at Core (see README.md).
  const coreUrl = env.CMS_API_PROXY || "https://processwire.ddev.site"
  // Brand, theme and colors chosen on Core's home page (the network settings), read once per
  // build or dev server start; the VITE_CMS_* variables where they're empty
  // The dev server waits up to 30 s for Core (DDEV starts both at once); a build tries 3 times
  const settings = await networkSettings(env.VITE_API_URL || coreUrl, command === "serve" ? 30 : 3)
  // Theme: src/themes/{name}.css, bundled as @cms-theme (imported in main.tsx). Only the chosen
  // theme ships. An unknown name in the settings falls back to VITE_CMS_THEME; an unknown
  // VITE_CMS_THEME stops the build.
  const themesDir = resolve(import.meta.dirname, "src/themes")
  const themeFileOf = (name: string) => (/^[a-z0-9-]+$/.test(name) ? resolve(themesDir, `${name}.css`) : "")
  const envTheme = env.VITE_CMS_THEME || "default"
  let theme = envTheme
  if (settings.theme && existsSync(themeFileOf(settings.theme))) theme = settings.theme
  else if (settings.theme) console.warn(`CMS settings: no theme "${settings.theme}" in src/themes/, using VITE_CMS_THEME`)
  const themeFile = themeFileOf(theme)
  if (!themeFile || !existsSync(themeFile)) {
    const themes = readdirSync(themesDir)
      .filter((f) => f.endsWith(".css"))
      .map((f) => f.slice(0, -4))
    throw new Error(`VITE_CMS_THEME="${theme}": no such theme. Themes: ${themes.join(", ")}`)
  }
  // Colors over the theme's, e.g. #16a34a or oklch(0.54 0.135 158), bundled as
  // virtual:cms-colors.css after the theme: the accent (--brand; a website's own accent color
  // still replaces it) and, in the duo theme only, the sidebar color (--sidebar-color, kept
  // dark by duo.css)
  const cssColor = (label: string, value: string) => {
    if (value && !/^[#a-zA-Z0-9(),.%\s/-]+$/.test(value)) {
      throw new Error(`${label} "${value}": use a CSS color such as #16a34a or oklch(0.54 0.135 158)`)
    }
    return value
  }
  const accent = cssColor("Accent color", settings.accentColor || (env.VITE_CMS_ACCENT?.trim() ?? ""))
  const sidebar = theme === "duo" ? cssColor("Sidebar color", settings.sidebarColor || (env.VITE_CMS_SIDEBAR?.trim() ?? "")) : ""
  const colorsCss = (accent ? `:root{--brand:${accent};--brand-on-dark:initial}` : "") + (sidebar ? `:root{--sidebar-color:${sidebar}}` : "")
  // The app's name, the brand (sidebar, login, browser tab): the home page's title, else
  // VITE_CMS_NAME
  const cmsName = settings.name || env.VITE_CMS_NAME?.trim() || "CMS"
  // Inside DDEV the dev server is reached through the DDEV router on https://cms.ddev.site
  // (additional hostname in .ddev/config.cms.yaml, routed to port 5174 by Traefik)
  const ddevHost = process.env.DDEV_HOSTNAME?.split(",").find((host) => host.startsWith("cms."))

  return {
    envDir,
    // Core's own address, for links and examples of the public API (the API drawer): in dev
    // the app reaches Core through the proxy, but front ends call Core directly
    define: {
      __CORE_URL__: JSON.stringify((env.VITE_API_URL || coreUrl).replace(/\/$/, "")),
      __CMS_NAME__: JSON.stringify(cmsName),
      __CMS_THEME__: JSON.stringify(theme),
    },
    plugins: [
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      {
        name: "cms-colors",
        resolveId: (id) => (id === "virtual:cms-colors.css" ? "\0cms-colors.css" : undefined),
        load: (id) => (id === "\0cms-colors.css" ? colorsCss : undefined),
      },
      {
        name: "cms-name",
        transformIndexHtml: (html) => html.replace("<title>CMS</title>", `<title>${escapeHtml(cmsName)}</title>`),
      },
    ],
    resolve: {
      alias: {
        "@cms-theme": themeFile,
        "@": resolve(import.meta.dirname, "./src"),
      },
    },
    server: {
      host: "0.0.0.0",
      port: 5174,
      strictPort: true,
      allowedHosts: ddevHost ? [ddevHost] : undefined,
      hmr: ddevHost ? { host: ddevHost, clientPort: 443, protocol: "wss" } : undefined,
      proxy: {
        "/api/": { target: coreUrl, changeOrigin: true, secure: false },
      },
    },
  }
})
