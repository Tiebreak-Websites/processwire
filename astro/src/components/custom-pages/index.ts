/**
 * Custom page components, found automatically: src/components/custom-pages/<name>/Page.astro,
 * <name> = the page's name in the CMS (a custom page's `name` in the API, the same in every
 * language). A custom page (CMS template "custom-page") has fields of its own, in `page.data`;
 * its component lays them out. A new custom page needs only its folder; templates/Custom.astro
 * renders it.
 */
const modules = import.meta.glob<{ default: any }>("./*/Page.astro", {
  eager: true,
});

export const customPageComponents: Record<string, any> = Object.fromEntries(
  Object.entries(modules).map(([path, module]) => [path.split("/")[1], module.default]),
);
