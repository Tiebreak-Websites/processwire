<?php namespace ProcessWire;

/**
 * Globals of the website
 *
 * `items` [ { name, title, schema, data } ]: values used across the website (header, footer,
 * company info). `schema`: the global's fields, as a block type's in blocks/; `data` keyed by
 * its field names, as a block's (text in the request language, page references, files). Published globals only (hidden ones with `?env=dev` in
 * development).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->globalList()]);
