/**
 * Local content (CONTENT_SOURCE=local): answers API URLs from JSON files in
 * src/content/, so pwFetch() returns the same shapes as the API.
 * One folder per site language code (languages.json):
 *
 *   global/{lang}/common.json        = GET common/
 *   global/{lang}/blocks.json        = GET blocks/?schema=1 (block types with their schemas)
 *   pages/{lang}/index.json          = GET pages/{id}/ of the home page ("/")
 *   pages/{lang}/about.json          = "/about/"
 *   pages/{lang}/about/team.json     = "/about/team/"
 *   documents/{lang}/{name}.json     = GET documents/{name}/ (the list: these without body and seo)
 *   menus/{lang}/{name}.json         = GET menus/{name}/
 *   collections/{lang}/{name}.json   = GET collections/{name}/?schema=1 (all items, the items' fields)
 *   data-tables/{lang}/{name}.json   = GET data-tables/{name}/
 *   sheet-and-costs/{lang}/{name}.json = GET sheet-and-costs/{name}/ (the list: all of them, in full)
 *   globals/{lang}/{name}.json       = GET globals/{name}/?schema=1 (header, footer…: data + schema)
 *
 * `npm run sync` writes these files from the API. A page's path comes from its
 * file, so hand-written pages need only title, template and data/blocks. Block types,
 * collections and globals keep their `schema` (sync-up needs it); like the API, it's returned only with
 * ?schema=1.
 * Lists follow each file's `sort` (the API's order, set by sync), then file name.
 * No language fallback: a file missing in a language is missing.
 */
import languages from "@src/data/languages.json";

const files = import.meta.glob("/src/content/**/*.json", { eager: true, import: "default" });

/** Without `sort`: it orders files (set by sync), it isn't API content. */
const content = (data) => {
  if (!data) return null;
  const { sort, ...rest } = data;
  return rest;
};

/** Files of a type in a language, by `sort` then name: [{ name, data }], name = path without .json */
function entries(type, lang) {
  const prefix = `/src/content/${type}/${lang}/`;
  return Object.entries(files)
    .filter(([file]) => file.startsWith(prefix))
    .map(([file, data]) => ({ name: file.slice(prefix.length, -".json".length), data, sort: data.sort ?? Infinity }))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
    .map(({ name, data }) => ({ name, data: content(data) }));
}

/** A document as the list has it: without its text and SEO */
const withoutText = ({ body, seo, ...data }) => data;

const file = (type, lang, name) => content(files[`/src/content/${type}/${lang}/${name}.json`]);

/** Pages of a language with id, path, depth and parentId filled in from their files. */
function pages(lang) {
  const list = entries("pages", lang).map(({ name, data }) => {
    const path = name === "index" ? "/" : `/${name}/`;
    return { ...data, id: data.id ?? path, path, depth: name === "index" ? 0 : name.split("/").length - 1 };
  });
  const byPath = new Map(list.map((page) => [page.path, page]));
  for (const page of list) {
    if (page.parentId !== undefined) continue;
    page.parentId = page.depth > 0 ? (byPath.get(page.path.replace(/[^/]+\/$/, ""))?.id ?? null) : null;
  }
  return list;
}

/** Without `schema` unless the URL asks for it (?schema=1), as the API */
const schemaIf = (data, query) => {
  if (!data || ["1", "true"].includes(query.get("schema") ?? "")) return data;
  const { schema, ...rest } = data;
  return rest;
};

const normalize = (path) => `/${String(path).replace(/^\/+|\/+$/g, "")}/`.replace("//", "/");

/** API routes → local data. Return null for 404. */
const routes = {
  "": (lang) => file("global", lang, "common")?.website,
  common: (lang) => file("global", lang, "common"),
  blocks: (lang, _, query) => {
    const data = file("global", lang, "blocks");
    return data && { ...data, items: (data.items ?? []).map((type) => schemaIf(type, query)) };
  },

  "static-paths": (lang) =>
    pages(lang).map((page) => ({
      params: page.path === "/" ? {} : { slug: page.path.replace(/^\/|\/$/g, "") },
      props: { id: page.id, template: page.template, title: page.title, parentId: page.parentId, depth: page.depth },
    })),

  pages: (lang, [id], query) => {
    const list = pages(lang);
    if (id) return list.find((page) => String(page.id) === id) ?? null;
    if (query.has("path")) return list.find((page) => page.path === normalize(query.get("path"))) ?? null;
    const items = list.map(({ seo, data, fields, blocks, schema, ...page }) => page);
    return { total: items.length, items };
  },

  documents: (lang, [name]) =>
    name ? file("documents", lang, name) : { items: entries("documents", lang).map(({ name, data }) => ({ ...withoutText(data), name })) },

  menus: (lang, [name]) =>
    name ? file("menus", lang, name) : { items: entries("menus", lang).map(({ name, data }) => ({ name, title: data.title ?? name })) },

  "data-tables": (lang, [name]) =>
    name ? file("data-tables", lang, name) : { items: entries("data-tables", lang).map(({ name, data }) => ({ name, title: data.title ?? name })) },

  "sheet-and-costs": (lang, [name]) =>
    name ? file("sheet-and-costs", lang, name) : { items: entries("sheet-and-costs", lang).map(({ name, data }) => ({ ...data, name })) },

  globals: (lang, [name], query) =>
    name
      ? schemaIf(file("globals", lang, name), query)
      : { items: entries("globals", lang).map(({ name, data }) => schemaIf({ name, ...data }, query)) },

  collections: (lang, [name], query) => {
    if (!name) return { items: entries("collections", lang).map(({ data }) => data.collection) };
    const data = file("collections", lang, name);
    if (!data) return null;
    const start = Number(query.get("start") ?? 0);
    const limit = Math.min(Number(query.get("limit") ?? 50), 500);
    return schemaIf({ ...data, total: data.items.length, start, limit, items: data.items.slice(start, start + limit) }, query);
  },
};

/**
 * Local answer to an API URL, as a Response (404 when there is no content).
 * @example localFetch(new URL("https://cms.example.com/api/acme/menus/main/?lang=es"), "https://cms.example.com/api/acme/")
 */
export function localFetch(url, apiUrl) {
  const base = new URL(apiUrl).pathname.replace(/\/?$/, "/");
  const path = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname;
  const [route = "", ...rest] = path.split("/").filter(Boolean);

  // ?lang is the API's language name; folders use the site's language code
  const apiLang = url.searchParams.get("lang");
  const lang = languages.find((l) => (l.apiLang ?? l.code) === apiLang)?.code ?? apiLang;

  const data = routes[route]?.(lang, rest, url.searchParams) ?? null;
  return data === null
    ? new Response(JSON.stringify({ success: false, message: "Not found (local content)" }), { status: 404 })
    : new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
}
