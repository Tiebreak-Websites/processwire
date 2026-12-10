/**
 * Shared image source resolution for AstroImage and AstroPicture.
 *
 * Content JSON stores image fields as URL strings:
 *   - local:  "/images/home/hero.jpg"  -> file at src/assets/images/home/hero.jpg
 *             (CMS images of local content too: "/images/cms/1181/hero.jpg", npm run sync)
 *   - public: any other local path, e.g. "/files/cms/1181/logo.svg" -> file in public/, as-is
 *   - remote: "https://cdn.example.com/hero.jpg" (domain must be in `image.domains`:
 *             API_URL's host and IMAGE_DOMAINS, astro.config.mjs)
 *
 * "/images/…" and remote raster images are optimized by Astro (WebP; remote ones are
 * downloaded at build time). Files in public/, SVGs and other non-raster sources are left
 * as-is and rendered as a plain <img>.
 */

// Must be a static pattern; resolved relative to the consuming site's root.
const localImages = import.meta.glob(
  "/src/assets/images/**/*.{png,jpg,jpeg,webp,avif,gif}",
);

const RASTER_EXT = /\.(png|jpe?g|webp|avif|gif)$/i;
const SVG_EXT = /\.svg$/i;

/** http(s) or protocol-relative URL. */
export function isRemoteUrl(src) {
  return typeof src === "string" && /^(https?:)?\/\//i.test(src);
}

/** ImageMetadata from `import img from "..."` (or an imported SVG component). */
export function isImageObject(src) {
  return (
    !!src && (typeof src === "object" || typeof src === "function") && "src" in src
  );
}

/** "auto", "" and nullish mean "not set" -> undefined, so it can be omitted. */
export function dimension(value) {
  return value === undefined || value === null || value === "" || value === "auto"
    ? undefined
    : value;
}

/**
 * Whether Astro has to download the image to measure it: only for a remote
 * URL missing width or height. Imported/local images (ImageMetadata) already
 * carry their dimensions, so `inferSize` would only cost an extra fetch.
 */
export function needsInferSize(src, width, height) {
  return (
    isRemoteUrl(src) &&
    (dimension(width) === undefined || dimension(height) === undefined)
  );
}

/**
 * loading/fetchpriority attributes:
 *   - priority          -> loading="eager" + fetchpriority="high" (hero/LCP)
 *   - loading="eager"   -> loading="eager" only
 *   - default           -> loading="lazy"
 *
 * @param {boolean | undefined} priority
 * @param {"lazy" | "eager" | undefined} [loading]
 * @returns {{ loading: "eager", fetchpriority: "high" } | { loading: "lazy" | "eager", fetchpriority?: undefined }}
 */
export function loadingAttributes(priority, loading = "lazy") {
  return priority
    ? { loading: "eager", fetchpriority: "high" }
    : { loading: loading ?? "lazy" };
}

/** Map "/images/x/y.jpg" -> "/src/assets/images/x/y.jpg". */
function toAssetKey(path) {
  const clean = decodeURI(path).replace(/^\.?\//, "");
  return clean.startsWith("images/") ? `/src/assets/${clean}` : null;
}

/**
 * Resolve an image source.
 *
 * Returns null for an empty source, otherwise `{ src, optimize }`:
 *   - optimize: true  -> pass `src` to <Image> / getImage()
 *   - optimize: false -> render a plain <img> (SVG, data: URI, other non-raster)
 *
 * Throws when a local raster path has no matching file in src/assets/images/.
 */
export async function resolveImage(input) {
  let src = await input;
  if (src && typeof src === "object" && "default" in src) src = src.default;
  if (!src) return null;

  if (isImageObject(src)) {
    // Read via `clone`: any property read on the imported image proxy makes
    // Astro emit the original file into dist/ as well.
    const format = (src.clone ?? src).format;
    return { src, optimize: format !== "svg" };
  }
  if (typeof src !== "string") return null;

  const path = src.split(/[?#]/)[0];

  if (isRemoteUrl(src)) {
    return { src, optimize: !SVG_EXT.test(path) };
  }
  if (!RASTER_EXT.test(path)) {
    return { src, optimize: false };
  }

  const key = toAssetKey(path);
  // Not "/images/…": a file in public/ (e.g. CMS images of local content), served as-is
  if (!key) return { src, optimize: false };
  const load = localImages[key];
  if (!load) {
    throw new Error(`[astro-wp] Local image "${src}" not found. Expected file at "${key.slice(1)}".`);
  }
  return { src: (await load()).default, optimize: true };
}

/** URL string for a plain <img>/<source> from a resolved (non-optimized) source. */
export function rawSrc(src) {
  return typeof src === "string" ? src : src.src;
}
