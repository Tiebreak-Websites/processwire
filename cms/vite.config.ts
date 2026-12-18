import { existsSync, readdirSync } from "node:fs"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // One .env for the whole project, in the project root (see .env.example). Only VITE_*
  // variables reach the browser; the rest is read here, on the dev server.
  const envDir = resolve(import.meta.dirname, "..")
  const env = loadEnv(mode, envDir, "")
  // Dev: requests to /api/ are proxied to Core, so the browser sees one origin and no CORS
  // setup is needed. Production: VITE_API_URL points at Core (see README.md).
  const coreUrl = env.CMS_API_PROXY || "https://processwire.ddev.site"
  // Theme: src/themes/{VITE_CMS_THEME}.css, bundled as @cms-theme (imported in main.tsx).
  // Only the chosen theme ships; an unknown name stops the build.
  const themesDir = resolve(import.meta.dirname, "src/themes")
  const theme = env.VITE_CMS_THEME || "default"
  const themeFile = resolve(themesDir, `${theme}.css`)
  if (!/^[a-z0-9-]+$/.test(theme) || !existsSync(themeFile)) {
    const themes = readdirSync(themesDir)
      .filter((f) => f.endsWith(".css"))
      .map((f) => f.slice(0, -4))
    throw new Error(`VITE_CMS_THEME="${theme}": no such theme. Themes: ${themes.join(", ")}`)
  }
  // Accent color over the theme's (--brand), e.g. #16a34a or oklch(0.54 0.135 158): bundled as
  // virtual:cms-accent.css after the theme. A website's own accent color still replaces it.
  const accent = env.VITE_CMS_ACCENT?.trim() ?? ""
  if (accent && !/^[#a-zA-Z0-9(),.%\s/-]+$/.test(accent)) {
    throw new Error(`VITE_CMS_ACCENT="${accent}": use a CSS color such as #16a34a or oklch(0.54 0.135 158)`)
  }
  const accentCss = accent ? `:root{--brand:${accent};--brand-on-dark:initial}` : ""
  // The app's name (sidebar, login, browser tab)
  const cmsName = env.VITE_CMS_NAME?.trim() || "CMS"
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
    },
    plugins: [
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      {
        name: "cms-accent",
        resolveId: (id) => (id === "virtual:cms-accent.css" ? "\0cms-accent.css" : undefined),
        load: (id) => (id === "\0cms-accent.css" ? accentCss : undefined),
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
