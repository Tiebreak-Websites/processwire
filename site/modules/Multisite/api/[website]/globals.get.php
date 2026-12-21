<?php namespace ProcessWire;

/**
 * Globals of the website
 *
 * `items` [ { name, title, data } ]: values used across the website (header, footer,
 * company info). `data` keyed by its field names, as a block's (text in the request language,
 * page references, files). With `?schema=1` each has its `schema`: its fields, as a block
 * type's in blocks/. Published globals only (hidden ones with `?env=dev` in development).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->globalList()]);
