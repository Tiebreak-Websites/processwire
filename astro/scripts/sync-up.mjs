/**
 * npm run sync-up: create or complete the website in ProcessWire from src/content/
 * (every language in src/data/languages.json): website, block types, data tables, sheet and costs
 * tables, collections (and a
 * missing item template, from existing fields), pages with their data, SEO and blocks, globals,
 * documents (with their PDFs), menus.
 * The reverse of npm run sync, for seeding a new website. Creates and updates, never deletes.
 *
 * Dry run by default: ProcessWire checks everything and rolls back; --apply saves.
 * Needs the API key (PW_API_KEY) of a developer (superuser with the developer role).
 *
 * Images and files: a local `url` is uploaded with the content: "/images/…" is a file in
 * src/assets/images/ (synced CMS images: /images/cms/…), any other "/…" a file in public/
 * (synced files: /files/cms/…). By hand too: { "url": "/images/hero.jpg", "description": "…" }.
 * A full URL is downloaded by ProcessWire.
 *
 * Env: API_URL (its website is the default target), PW_API_KEY
 * @example npm run sync-up                          # dry run: report what would happen
 * @example npm run sync-up -- --apply               # save
 * @example npm run sync-up -- --website=acme --apply  # into another website (new or existing)
 * @example npm run sync-up -- --out=bundle.json     # only write the request body
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = join(root, "src/content");

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...value] = arg.replace(/^--/, "").split("=");
    return [key, value.length ? value.join("=") : true];
  }),
);

const { API_URL, PW_API_KEY } = process.env;
if (!API_URL) throw new Error("API_URL is not set (.env)");

const languages = JSON.parse(await readFile(join(root, "src/data/languages.json"), "utf8"));

/** JSON files of a folder, recursively: [{ name, data }], name = path without .json */
async function files(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  const out = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const file = join(entry.parentPath ?? entry.path, entry.name);
    out.push({ name: relative(dir, file).replace(/\\/g, "/").slice(0, -".json".length), data: JSON.parse(await readFile(file, "utf8")) });
  }
  // The API's order (`sort`, set by sync), then name
  return out.sort((a, b) => (a.data.sort ?? Infinity) - (b.data.sort ?? Infinity) || a.name.localeCompare(b.name));
}

const withoutSort = ({ sort, ...data }) => data;

/** Menu items without IDs (hand-written) get their position as ID, to match languages */
const menuItems = (items = [], prefix = "") =>
  items.map((item, i) => ({ ...item, id: item.id ?? `${prefix}${i}`, children: menuItems(item.children, `${prefix}${i}.`) }));

/** One language's documents, as the public API returns them */
async function languageContent(code) {
  const pages = (await files(join(contentDir, "pages", code))).map(({ name, data }) => {
    const path = name === "index" ? "/" : `/${name}/`;
    const page = withoutSort(data);
    return {
      ...page,
      id: page.id ?? path,
      path,
      depth: name === "index" ? 0 : name.split("/").length - 1,
      blocks: (page.blocks ?? []).map((block, i) => ({ ...block, id: block.id ?? `${path}#${i}` })),
    };
  });
  const common = JSON.parse(await readFile(join(contentDir, "global", code, "common.json"), "utf8").catch(() => "{}"));
  const blocks = JSON.parse(await readFile(join(contentDir, "global", code, "blocks.json"), "utf8").catch(() => "{}"));
  return {
    common,
    blocks: blocks.items ?? [],
    pages,
    menus: (await files(join(contentDir, "menus", code))).map(({ name, data }) => ({ ...withoutSort(data), name, items: menuItems(data.items) })),
    collections: (await files(join(contentDir, "collections", code))).map(({ data }) => withoutSort(data)),
    // Named by their file when the JSON has no name
    dataTables: (await files(join(contentDir, "data-tables", code))).map(({ name, data }) => ({ name, ...withoutSort(data) })),
    // Sheet and costs tables (each language's labels and rows become its CSV in the CMS)
    sheetAndCosts: (await files(join(contentDir, "sheet-and-costs", code))).map(({ name, data }) => ({ name, ...withoutSort(data) })),
    // Globals with their schema (the CMS creates or updates each)
    globals: (await files(join(contentDir, "globals", code))).map(({ name, data }) => ({ name, ...withoutSort(data) })),
    // Documents with their text and PDF (the API's order)
    documents: (await files(join(contentDir, "documents", code))).map(({ name, data }) => ({ name, ...withoutSort(data) })),
  };
}

const content = {};
for (const language of languages) content[language.apiLang ?? language.code] = await languageContent(language.code);
const defaultContent = content[languages[0].apiLang ?? languages[0].code];

// Local images and files: objects whose `url` is a local file ("/images/…" in
// src/assets/images/, other "/…" in public/), uploaded (base64) and keyed by that url.
// Not menu items (their url is a link).
const localFile = (url) =>
  url.startsWith("/images/") ? join(root, "src/assets", decodeURIComponent(url)) : join(root, "public", decodeURIComponent(url));
const uploads = {};
const missing = [];
async function collectUploads(value) {
  if (Array.isArray(value)) {
    for (const item of value) await collectUploads(item);
  } else if (value && typeof value === "object") {
    const { url } = value;
    const isLocalFile = typeof url === "string" && /^\/[^/]/.test(url) && /\.[a-z0-9]+$/i.test(url) && !("children" in value) && !("page" in value);
    if (isLocalFile && !(url in uploads)) {
      const data = url.split("/").includes("..") ? null : await readFile(localFile(url)).catch(() => null);
      if (data) uploads[url] = { name: basename(url), data: data.toString("base64") };
      else missing.push(url);
    }
    for (const item of Object.values(value)) await collectUploads(item);
  }
}
await collectUploads(content);
if (missing.length) {
  console.error(
    `Not found ("/images/…" in src/assets/images/, other "/…" in public/; run npm run sync, or fix the urls):\n  ${[...new Set(missing)].join("\n  ")}`,
  );
  process.exit(1);
}

const body = {
  website: args.website || defaultContent.common.website?.name || new URL(API_URL).pathname.split("/").filter(Boolean).pop(),
  languages: languages.map((language) => language.apiLang ?? language.code),
  content,
  files: uploads,
  dryRun: !args.apply,
};

if (args.out) {
  await writeFile(args.out, JSON.stringify(body, null, 2));
  console.log(`Wrote ${args.out}`);
  process.exit(0);
}
if (!PW_API_KEY) throw new Error("PW_API_KEY is not set (.env): the API key of a developer (superuser + developer role)");

// API_URL is …/api/{website}/: the import is …/api/website-import/import/ (WebsiteImport module)
const url = new URL("../website-import/import/", API_URL.replace(/\/?$/, "/"));
const size = Object.values(uploads).reduce((sum, file) => sum + file.data.length * 0.75, 0);
console.log(
  `${body.dryRun ? "Dry run" : "Importing"}: website "${body.website}" (${body.languages.join(", ")}), ${Object.keys(uploads).length} files (${(size / 1048576).toFixed(1)} MB) → ${url}`,
);

const res = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${PW_API_KEY}` },
  body: JSON.stringify(body),
});
const report = await res.json().catch(() => null);
if (!report || !("applied" in report)) {
  console.error(`Failed: ${res.status} ${report?.message ?? res.statusText}`);
  process.exit(1);
}

const list = (title, items) => items.length && console.log(`\n${title} (${items.length}):\n  ${items.join("\n  ")}`);
list("Created", report.created);
list("Updated", report.updated);
list("Warnings", report.warnings);
const errors = Object.entries(report.errors ?? {});
list(
  "Errors",
  errors.map(([key, message]) => `${key}: ${message}`),
);

if (errors.length) {
  console.error("\nNothing was saved: fix the errors and run again.");
  process.exit(1);
}
console.log(report.applied ? "\nSaved." : "\nDry run: nothing was saved. Run with --apply to save.");
