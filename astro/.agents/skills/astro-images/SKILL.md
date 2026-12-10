---
name: astro-images
description: Image and file workflows of the Astro starter - AstroImage / AstroPicture (src/components/ui/image/), which sources are optimized (src/assets/images/, remote CMS images on image.domains) and which are served as-is (public/), CMS images in API and local content modes, IMAGE_DOMAINS, and the cms-files integration that copies CMS files used by the pages into static builds. Use when showing an image or a CMS file, adding images to the starter, an image isn't optimized or a build fails on an image, or a built page still links to the CMS.
---

# Images and files

## Source of truth

- `src/components/ui/image/AstroImage.astro`, `AstroPicture.astro`, `image-utils.js`
  (`resolveImage()`: the source rules).
- `astro.config.mjs` (`image.domains`, the `cmsFiles` integration), `scripts/cms-files.mjs`.
- `scripts/sync.mjs` (where synced images and files go).

If this skill disagrees with those files, the files win; update this skill.

## Which source does what

| `src` / `image.url` | File | Result |
|---|---|---|
| `https://…` on a host in `image.domains` | CMS (API content) or another site | Downloaded at build time, WebP + srcset |
| `/images/…` | `src/assets/images/…` (synced CMS images: `/images/cms/…`) | Optimized; the build fails if the file is missing |
| other `/…` | `public/…` (synced files: `/files/cms/…`) | As-is, plain `<img>` |
| `import hero from "@src/assets/images/…"` | `src/assets/` | Optimized |
| any `.svg` (and other non-raster) | anywhere | As-is |

So CMS images are optimized in both content modes: from the CMS in API mode, from
`src/assets/images/cms/` in local mode.

## 1. Show a CMS image

```astro
<AstroImage image={data.image} className="h-auto w-full rounded-lg" sizes="(min-width: 48rem) 50vw, 100vw" />
```

`image` is the API's file object (`{ url, width, height, description }`): width, height and alt
(its description, unless `alt` is given) come from it. Use `priority` for the hero / LCP image.

## 2. Add the starter's own images

Put them in `src/assets/images/` and use `src="/images/…"` (or an import). Never put images
that should be optimized in `public/`.

## 3. CMS hosts

`image.domains` = the host of `API_URL` + `IMAGE_DOMAINS` (comma-separated). Set
`IMAGE_DOMAINS` to the host ProcessWire serves files from when it differs from the API's
(DDEV: `processwire.ddev.site`). Images from other hosts are linked unoptimized.

## 4. Static builds don't link to the CMS

`scripts/cms-files.mjs` (an Astro integration, registered in `astro.config.mjs`, static builds
only) runs after the build: every CMS file URL left in the built HTML (rich text images, PDF
links, SVGs, srcsets) is downloaded into `dist/` with the same path
(`dist/site/assets/files/1181/brochure.pdf`) and rewritten to `/site/assets/files/…`. A file
that can't be downloaded keeps its URL (build warning). Nothing to do per component: render
CMS URLs as they come.

## Debugging

| Symptom | Check |
|---|---|
| Remote image not optimized (`<img src="https://…">`) | Its host isn't in `image.domains`: set `IMAGE_DOMAINS` |
| Build error "Local image … not found" | A `/images/…` path without the file in `src/assets/images/` (local content: run `npm run sync`) |
| Image stretched or layout shift | No width/height: pass them, or use `image={…}` (the CMS object has them) |
| Built page still has CMS URLs | Server mode (no copying), a download failed (see the build log), or the host isn't a CMS host |
