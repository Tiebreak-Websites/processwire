/**
 * Astro integration: a static build doesn't link to the CMS for files.
 *
 * After the build, every URL of a CMS file in the generated HTML
 * (https://{cms host}/…/site/assets/files/1181/brochure.pdf: links, rich text images, SVGs,
 * srcsets…) is downloaded into the build output with the same path
 * (dist/site/assets/files/1181/brochure.pdf) and rewritten to it (/site/assets/files/…).
 * Raster images shown with AstroImage are already downloaded and optimized by Astro (/_astro/).
 * A file that can't be downloaded keeps its CMS URL (a warning).
 *
 * @example
 * // astro.config.mjs
 * integrations: [cmsFiles({ hosts: ["cms.example.com"] })]
 */
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** @param {{ hosts: string[] }} options Hosts the CMS serves files from */
export default function cmsFiles({ hosts }) {
  return {
    name: "cms-files",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        if (!hosts.length) return;
        const out = fileURLToPath(dir);
        // https://host/…/site/assets/files/… up to a quote, space, bracket or query
        const pattern = new RegExp(`https?://(?:${hosts.map(escape).join("|")})((?:/[^"'\\s<>()?#]*?)?/site/assets/files/[^"'\\s<>()?#,]+)`, "g");

        const pages = (await readdir(out, { recursive: true, withFileTypes: true }))
          .filter((entry) => entry.isFile() && entry.name.endsWith(".html"))
          .map((entry) => join(entry.parentPath, entry.name));

        // Every file URL used, with its local path (the URL's path)
        const files = new Map();
        const contents = new Map();
        for (const page of pages) {
          const html = await readFile(page, "utf8");
          contents.set(page, html);
          for (const [url, path] of html.matchAll(pattern)) files.set(url, decodeURI(path));
        }

        const local = new Map(); // url => local path, for the downloaded ones
        for (const [url, path] of files) {
          if (path.split("/").includes("..")) continue;
          try {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            await mkdir(dirname(join(out, path)), { recursive: true });
            await writeFile(join(out, path), Buffer.from(await res.arrayBuffer()));
            local.set(url, encodeURI(path));
          } catch (error) {
            logger.warn(`${url} not downloaded (${error.message}): the page keeps the CMS URL`);
          }
        }

        let rewritten = 0;
        for (const [page, html] of contents) {
          const next = html.replace(pattern, (url) => local.get(url) ?? url);
          if (next !== html) {
            await writeFile(page, next);
            rewritten++;
          }
        }
        if (files.size) logger.info(`${local.size} CMS files downloaded to the build, ${rewritten} pages rewritten`);
      },
    },
  };
}
