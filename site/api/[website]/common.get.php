<?php namespace ProcessWire;

/**
 * Website and global endpoints
 *
 * What every page of a front end needs: `website` (as `GET /api/{website}/`, without its
 * links) and the URLs of the website's global endpoints: `static-paths` (for Astro's
 * getStaticPaths()).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => $api->common());
