import { useRouterState } from "@tanstack/react-router"

/**
 * The network: what belongs to no website (`/network/…`), for superusers and network
 * administrators (`isSuperuser()`: Core gives both a superuser's rights).
 */

/** Core's home page: it holds the network settings (site/modules/Multisite/migrations/templates/home.php) */
export const NETWORK_PAGE_ID = 1

/** Whether a network screen is open */
export function useOnNetwork() {
  return useRouterState({ select: (state) => /^\/network(\/|$)/.test(state.location.pathname) })
}
