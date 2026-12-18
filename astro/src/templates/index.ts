// Templates
import Default from "./Default.astro";
import Blocks from "./Blocks.astro";
import Custom from "./Custom.astro";

// ProcessWire page template name → Astro template component.
// Each template gets `page` and `parent` (null for top-level pages) props.
// Add new templates here; used by src/pages/[...slug].astro.
export const templates = {
  "basic-page": Default,
  "custom-page": Custom, // its component: src/components/custom-pages/<page name>/Page.astro
  "blocks-page": Blocks,
};

export type TemplateName = keyof typeof templates;

// Template component for a page, falling back to Default
export function getTemplate(page: { template?: string }) {
  return templates[page?.template as TemplateName] || Default;
}
