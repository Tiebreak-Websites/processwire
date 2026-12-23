/**
 * Network endpoints: shared by every website of the CMS, at /api/network/ next to the
 * website's own API (API_URL), told which website by a `website` field.
 */
import { getLang } from "../utility/util.js";
import { apiLang, getApiUrl } from "./processwire.js";

/**
 * Where a contact form posts, and the website it belongs to (the last segment of API_URL).
 * The CMS saves it in the website's inbox and emails it to its contact email in the page's language; the browser posts
 * the form itself (form data, no CORS preflight), so this only builds the address.
 * @returns {{ action: string, website: string }}
 * @example
 * const { action, website } = contactForm(Astro);
 * // <form method="post" action={action}><input type="hidden" name="website" value={website}> …
 */
export function contactForm(astro) {
  const apiUrl = new URL(getApiUrl(astro));
  const website = apiUrl.pathname.split("/").filter(Boolean).pop() ?? "";
  const action = new URL("/api/network/submit-contact-form/", apiUrl);
  action.searchParams.set("lang", apiLang(getLang(astro)));
  return { action: action.href, website };
}
