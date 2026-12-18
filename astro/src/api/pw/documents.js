/**
 * Documents of the website (terms, privacy policy, price lists): rich text with an optional
 * PDF version, in the CMS's order. They aren't CMS pages: the site shows them with its own
 * routes (src/pages/documents/, rename the folder for another URL).
 *   list:     [{ id, name, title, summary, pdf, modified, api }]
 *   document: { id, name, title, summary, body, pdf, seo, modified }
 *   pdf:      { url, basename, filesize, … } or null: the build language's PDF, else the
 *             default language's. Static builds copy it into the site
 *             (scripts/cms-files.mjs): links to it don't point at the CMS.
 */
import { pwGet } from "./processwire.js";

/**
 * All documents ([] when the website has them turned off)
 * @example const documents = await getDocuments(Astro);
 */
export async function getDocuments(astro) {
  return (await pwGet({ path: "documents/", astro }))?.items ?? [];
}

/**
 * One document with its text, null when it doesn't exist (or isn't public)
 * @example const document = await getDocument("terms", Astro);
 */
export async function getDocument(name, astro) {
  return pwGet({ path: `documents/${name}/`, astro });
}

/**
 * Paths for getStaticPaths() of a [document].astro route: one per document
 * @example export const getStaticPaths = getDocumentPaths;
 */
export async function getDocumentPaths() {
  return (await getDocuments()).map((document) => ({ params: { document: document.name } }));
}

/**
 * A file size for people, in the page's language: "120 KB", "1.4 MB"
 * @example formatFileSize(document.pdf.filesize, getLang(Astro))
 */
export function formatFileSize(bytes, lang = "en") {
  const units = ["byte", "kilobyte", "megabyte", "gigabyte"];
  let value = Number(bytes) || 0;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  return new Intl.NumberFormat(lang, { style: "unit", unit: units[unit], unitDisplay: "short", maximumFractionDigits: unit > 1 ? 1 : 0 }).format(
    value,
  );
}
