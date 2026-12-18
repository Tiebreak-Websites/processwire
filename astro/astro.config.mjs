// @ts-check
import { defineConfig, fontProviders } from "astro/config";
import { loadEnv } from "vite";
import node from "@astrojs/node";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import cmsFiles from "./scripts/cms-files.mjs";

// Settings from .env
const { ASTRO_SSR, SITE_DOMAIN, SITE_SUBDOMAIN, API_URL, IMAGE_DOMAINS } = loadEnv(process.env.NODE_ENV ?? "", process.cwd(), "");

// ASTRO_SSR=1: Node server, else static build
const ssr = Number(ASTRO_SSR) === 1;

// CMS hosts: the API's and IMAGE_DOMAINS (comma-separated)
const imageDomains = [
  ...(API_URL ? [new URL(API_URL).hostname] : []),
  ...(IMAGE_DOMAINS || "")
    .split(",")
    .map((domain) => domain.trim())
    .filter(Boolean),
];

// DDEV hostname (astro.ddev.site), empty outside DDEV
const ddevHost = process.env.DDEV_HOSTNAME?.split(",").find((host) => host.startsWith("astro."));

// https://astro.build/config
export default defineConfig({
  site: "https://" + (SITE_SUBDOMAIN && Number(SITE_SUBDOMAIN) !== 0 ? SITE_SUBDOMAIN + "." : "") + SITE_DOMAIN,
  output: ssr ? "server" : "static",
  adapter: ssr ? node({ mode: "standalone" }) : undefined,

  devToolbar: {
    enabled: false,
  },

  // Images (astro-images skill)
  image: {
    domains: [...new Set(["cms.plexop.dev", ...imageDomains])],
    layout: "constrained",
  },

  // Fonts: self-hosted Google Fonts (astro-ui skill)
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
    // Static builds: copy used CMS files into the build
    ...(ssr ? [] : [cmsFiles({ hosts: imageDomains })]),
    sitemap({
      filter: (page) => {
        const exclude = ["/admin/", "/login/", "/guidelines/"];
        return !exclude.some((path) => page.includes(path));
      },
    }),
  ],

  // ─── DDEV SECTION (dev server only, harmless elsewhere) ───
  // Tailwind isn't DDEV: its plugin is here because Astro has only one `vite` key

  vite: {
    // Tailwind 4
    plugins: [tailwindcss()],
    server: {
      strictPort: true,
      hmr: ddevHost ? { host: ddevHost, clientPort: 443, protocol: "wss" } : undefined,
    },
  },

  server: {
    host: "0.0.0.0",
    port: 4321,
    allowedHosts: ddevHost ? [ddevHost] : [],
  },
});
