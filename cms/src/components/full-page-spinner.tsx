/**
 * Full-page loading spinner (DESIGN.md → "Loading"): the same as the one index.html shows
 * while the app loads (styles there), for the wait on the session and websites after it.
 */
export function FullPageSpinner() {
  return <div className="boot-spinner" role="status" aria-label="Loading" />
}
