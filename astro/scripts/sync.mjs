/**
 * npm run sync: copy the website's content from the ProcessWire API to src/content/
 * (for CONTENT_SOURCE=local), for every language in src/data/languages.json.
 * Layout: see src/api/pw/local.js. Replaces each language's files; nothing is
 * written unless every request succeeds.
 *
 * Images and files of ProcessWire (…/site/assets/files/1181/hero.jpg) are downloaded, and
 * their `url` in the JSON becomes the local one:
 *   - raster images → src/assets/images/cms/1181/hero.jpg, url "/images/cms/1181/hero.jpg"
 *     (optimized by Astro at build time, like API images)
 *   - other files (PDF, SVG…) → public/files/cms/1181/doc.pdf, url "/files/cms/1181/doc.pdf"
 * npm run sync-up uploads them. Files in those cms/ folders that no JSON refers to any more
 * are removed; other files there are yours.
 *
 * Env: API_URL, PW_ENV=dev (hidden pages too), PW_API_KEY
 * @example npm run sync          # all languages
 * @example npm run sync -- es    # one language
 */
import { readFile, readdir, writeFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = join(root, "src/content");
const types = ["global", "pages", "documents", "menus", "collections", "data-tables", "sheet-and-costs", "globals"];

const { API_URL, PW_ENV, PW_API_KEY } = process.env;
if (!API_URL) throw new Error("API_URL is not set (.env)");

const languages = JSON.parse(await readFile(join(root, "src/data/languages.json"), "utf8"));
const only = process.argv.slice(2);
const selected = only.length ? languages.filter((l) => only.includes(l.code)) : languages;

async function get(path, apiLang, query = {}) {
  const url = /^https?:\/\//.test(path) ? new URL(path) : new URL(path, API_URL.replace(/\/?$/, "/"));
  url.searchParams.set("lang", apiLang);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, String(value));
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      ...(PW_ENV === "dev" ? { Env: "dev" } : {}),
      ...(PW_API_KEY ? { Authorization: `Bearer ${PW_API_KEY}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

/** Every file of one language: { "pages/about.json": data, … } */
async function fetchLanguage(apiLang) {
  const files = {
    "global/common.json": await get("common/", apiLang),
    // Block types with their schemas (?schema=1: for npm run sync-up)
    "global/blocks.json": await get("blocks/", apiLang, { schema: 1 }),
  };

  const pages = await get("pages/", apiLang);
  for (const [sort, item] of pages.items.entries()) {
    const name = item.path.replace(/^\/|\/$/g, "") || "index";
    // sort: the API's order (local.js lists files by it; file names can't keep it)
    // A custom page with its schema (?schema=1: npm run sync-up creates its fields in the CMS)
    const query = item.template === "custom-page" ? { schema: 1 } : undefined;
    files[`pages/${name}.json`] = { sort, ...(await get(`pages/${item.id}/`, apiLang, query)) };
  }

  for (const [sort, menu] of (await get("menus/", apiLang)).items.entries()) {
    files[`menus/${menu.name}.json`] = { sort, title: menu.title, ...(await get(`menus/${menu.name}/`, apiLang)) };
  }

  for (const [sort, { name }] of (await get("collections/", apiLang)).items.entries()) {
    // With its schema (?schema=1: npm run sync-up creates its fields in the CMS)
    const first = await get(`collections/${name}/`, apiLang, { start: 0, limit: 500, schema: 1 });
    const items = [...first.items];
    while (items.length < first.total) {
      const next = await get(`collections/${name}/`, apiLang, { start: items.length, limit: 500 });
      if (!next.items.length) break;
      items.push(...next.items);
    }
    files[`collections/${name}.json`] = { sort, ...first, start: 0, limit: items.length, items };
  }

  // Data tables (none when the website has them turned off)
  for (const [sort, { name }] of (await get("data-tables/", apiLang)).items.entries()) {
    files[`data-tables/${name}.json`] = { sort, ...(await get(`data-tables/${name}/`, apiLang)) };
  }

  // Sheet and costs tables (none when the website has them turned off): the list holds each one
  // whole, in the order of the tabs
  for (const [sort, { api, ...table }] of (await get("sheet-and-costs/", apiLang)).items.entries()) {
    files[`sheet-and-costs/${table.name}.json`] = { sort, ...table };
  }

  // Documents with their text (none when the website has them turned off); their PDFs are
  // downloaded below like every other file
  for (const [sort, { name }] of (await get("documents/", apiLang)).items.entries()) {
    files[`documents/${name}.json`] = { sort, ...(await get(`documents/${name}/`, apiLang)) };
  }

  // Globals (header, footer…): the list holds each one whole, data and schema (?schema=1: for
  // npm run sync-up)
  for (const [sort, item] of (await get("globals/", apiLang, { schema: 1 })).items.entries()) {
    files[`globals/${item.name}.json`] = { sort, ...item };
  }
  return files;
}

const fetched = [];
for (const language of selected) {
  const apiLang = language.apiLang ?? language.code;
  console.log(`Fetching ${language.code} (?lang=${apiLang}) from ${API_URL}`);
  fetched.push([language.code, await fetchLanguage(apiLang)]);
}

// Images and files: { url, basename, … } objects (JsonApi's file format) anywhere in the content
const filesPrefix = "/site/assets/files/";
const raster = /\.(png|jpe?g|webp|avif|gif)$/i;
// Local url prefix => folder (both owned by sync: their files are replaced and pruned)
const targets = {
  "/images/cms/": join(root, "src/assets/images/cms"),
  "/files/cms/": join(root, "public/files/cms"),
};
const diskPath = (url) => {
  const prefix = Object.keys(targets).find((p) => url.startsWith(p));
  return prefix ? join(targets[prefix], url.slice(prefix.length)) : null;
};
const downloads = new Map(); // remote url => local url

function collectFiles(value) {
  if (Array.isArray(value)) return value.forEach(collectFiles);
  if (!value || typeof value !== "object") return;
  if (typeof value.url === "string" && typeof value.basename === "string" && /^https?:\/\//.test(value.url)) {
    // The part after /site/assets/files/ (ProcessWire may be in a subfolder): {page id}/{name}
    const pathname = decodeURIComponent(new URL(value.url).pathname);
    const at = pathname.indexOf(filesPrefix);
    const rel = at >= 0 ? pathname.slice(at + filesPrefix.length) : null;
    if (rel && !rel.split("/").includes("..")) {
      const local = (raster.test(rel) ? "/images/cms/" : "/files/cms/") + rel;
      downloads.set(value.url, local);
      value.url = local;
    }
    return;
  }
  Object.values(value).forEach(collectFiles);
}
for (const [, files] of fetched) collectFiles(Object.values(files));

const downloaded = [];
for (const [url, local] of downloads) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  downloaded.push([local, Buffer.from(await res.arrayBuffer())]);
}

for (const [code, files] of fetched) {
  for (const type of types) await rm(join(contentDir, type, code), { recursive: true, force: true });
  for (const [file, data] of Object.entries(files)) {
    const [type, ...rest] = file.split("/");
    const target = join(contentDir, type, code, ...rest);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(data, null, 2) + "\n");
  }
  console.log(`${code}: ${Object.keys(files).length} files`);
}

for (const [local, data] of downloaded) {
  const path = diskPath(local);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

// Remove files in the cms/ folders that no JSON in src/content/ refers to any more
const referenced = new Set();
const collectRefs = (value) => {
  if (Array.isArray(value)) return value.forEach(collectRefs);
  if (!value || typeof value !== "object") return;
  if (typeof value.url === "string" && diskPath(value.url)) referenced.add(diskPath(value.url));
  Object.values(value).forEach(collectRefs);
};
for (const entry of await readdir(contentDir, { recursive: true, withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith(".json")) collectRefs(JSON.parse(await readFile(join(entry.parentPath, entry.name), "utf8")));
}
let removed = 0;
for (const dir of Object.values(targets)) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isFile() && !referenced.has(path)) {
      await rm(path);
      removed++;
    }
  }
  // Folders left empty (deepest first)
  const dirs = entries.filter((entry) => entry.isDirectory()).map((entry) => join(entry.parentPath, entry.name));
  for (const sub of dirs.sort((a, b) => b.length - a.length)) {
    if (!(await readdir(sub)).length) await rm(sub, { recursive: true });
  }
}
console.log(
  `files: ${downloaded.length} downloaded (images: src/assets/images/cms/, other files: public/files/cms/)${removed ? `, ${removed} removed` : ""}`,
);
