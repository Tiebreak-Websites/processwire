/**
 * What every page needs: the website (name, title, url, languages, settings).
 */
import { pwGet } from "./processwire.js";

/**
 * @example
 * const { website } = await getCommon(Astro);
 * website.settings.accent_color
 */
export async function getCommon(astro) {
  return pwGet({ path: "common/", astro });
}
