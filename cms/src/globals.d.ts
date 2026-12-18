/** Core's address (vite.config.ts `define`): VITE_API_URL, or in dev the proxy's target */
declare const __CORE_URL__: string

/** The theme's CSS (vite.config.ts alias): src/themes/{VITE_CMS_THEME}.css */
declare module "@cms-theme"

/** VITE_CMS_ACCENT as the theme's --brand (vite.config.ts plugin); empty when not set */
declare module "virtual:cms-accent.css"

/** The app's name (vite.config.ts `define`): VITE_CMS_NAME, default "CMS" */
declare const __CMS_NAME__: string
