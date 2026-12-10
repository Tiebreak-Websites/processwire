// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import { loadEnv } from "vite";
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import cmsFiles from './scripts/cms-files.mjs';

// Get the value of the ASTRO_SSR environment variable from .env
const { ASTRO_SSR, SITE_DOMAIN, SITE_SUBDOMAIN, SITE_LANG, API_URL, IMAGE_DOMAINS } = loadEnv(process.env, process.cwd(), "");

// CMS hosts: the API's and IMAGE_DOMAINS (comma-separated, e.g. where ProcessWire serves its
// files). Their images are optimized by Astro, their other files copied into static builds.
const imageDomains = [
  ...(API_URL ? [new URL(API_URL).hostname] : []),
  ...(IMAGE_DOMAINS || "").split(",").map((domain) => domain.trim()).filter(Boolean),
];

// Inside DDEV the dev server is reached through the DDEV router on https://astro.ddev.site
// (additional hostname in .ddev/config.astro.yaml, routed to port 4321 by Traefik)
const ddevHost = process.env.DDEV_HOSTNAME?.split(",").find((host) => host.startsWith("astro."));

// https://astro.build/config
export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: 4321,
    allowedHosts: ddevHost ? [ddevHost] : [],
  },

  vite: {
    // Tailwind 4: imported in src/assets/css/global.css
    plugins: [tailwindcss()],
    server: {
      strictPort: true,
      hmr: ddevHost ? { host: ddevHost, clientPort: 443, protocol: "wss" } : undefined,
    },
  },

  site: 'https://' + (SITE_SUBDOMAIN && SITE_SUBDOMAIN != 0 ? SITE_SUBDOMAIN + '.' : '') + SITE_DOMAIN,
  output: ASTRO_SSR == 1 ? 'server' : 'static',
  adapter: ASTRO_SSR == 1 ? node({ mode: 'standalone' }) : undefined,

  devToolbar: {
    enabled: false
  },

  // Images: AstroImage / AstroPicture (src/components/ui/image/),
  // files in src/assets/images/. Rules: .agents/skills/astro-images/SKILL.md
  image: {
    domains: [...new Set(["cms.plexop.dev", ...imageDomains])],
    // Every optimized image gets a WebP srcset up to its own width.
    layout: "constrained",
  },

  // Fonts: downloaded from Google Fonts at build time and served from the site itself (no
  // requests to Google). Each family's cssVariable is used as a font token in
  // src/assets/css/tailwind.css and loaded with <Font> in src/components/base/BaseHead.astro.
  // Rules: .agents/skills/astro-ui/SKILL.md ("Fonts")
  fonts: [
    {
      provider: fontProviders.google(),
      name: "Inter",
      cssVariable: "--font-inter",
      weights: ["400 700"],
      styles: ["normal"],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["system-ui", "sans-serif"],
    },
  ],

  integrations: [
    // Static builds: CMS files used by the pages are copied into the build (no CMS links)
    ...(ASTRO_SSR == 1 ? [] : [cmsFiles({ hosts: imageDomains })]),
    sitemap({
      filter: (page) => {
        const exclude = ['/admin/', '/login/', '/guidelines/'];
        return !exclude.some(path => page.includes(path));
      }
    })]
});
