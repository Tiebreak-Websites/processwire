<?php namespace ProcessWire;

/**
 * Paths for Astro's getStaticPaths()
 *
 * Every public page in tree order as
 * `{ params: { slug }, props: { id, template, title, parentId, depth, api } }`, ready to return
 * from getStaticPaths() in one `[...slug].astro` route for every level: `slug` is the full path
 * ("about/team"), the home page has none. `props.api` is the page's endpoint, to fetch its
 * fields and blocks; `depth` 0 = top level. Paths are in the request language (`?lang`).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => $api->staticPaths());
