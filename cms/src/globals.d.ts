/** Core's address (vite.config.ts `define`): VITE_API_URL, or in dev the proxy's target */
declare const __CORE_URL__: string

/** The theme's CSS (vite.config.ts alias): src/themes/{name}.css, the network settings' theme or VITE_CMS_THEME */
declare module "@cms-theme"

/**
 * Colors over the theme's (vite.config.ts plugin): the accent (the network settings' or
 * VITE_CMS_ACCENT, as --brand) and in the duo theme the sidebar color (the network settings'
 * or VITE_CMS_SIDEBAR, as --sidebar-color); empty when none is set
 */
declare module "virtual:cms-colors.css"

/** The app's name, the brand (vite.config.ts `define`): the home page's title, else VITE_CMS_NAME, else "CMS" */
declare const __CMS_NAME__: string

/** The theme's name (vite.config.ts `define`): the network settings' theme or VITE_CMS_THEME */
declare const __CMS_THEME__: string
