<?php namespace ProcessWire;

/**
 * A page with its content and blocks
 *
 * The route properties plus `seo` { title, description, image }, `data` (the values of the
 * page's other fields, e.g. `body`, keyed by name) and `blocks`: [ { id, type, data } ],
 * `type` being the block type's name and `data` its values in the request language,
 * filtered through the block type's schema. With `?schema=1` also `schema` (the fields of
 * `data`, in the block schema format) and each block's `schema`. A custom page (template
 * `custom-page`) has its own fields: `data` holds their values, as a global's, and `schema`
 * is its own schema; its `blocks` are always empty.
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params, $pages) {
	$page = ctype_digit((string) $params['id']) ? $pages->get((int) $params['id']) : null;
	if (!$page || !$page->id || !$api->isPublic($page) || Websites::instance()->sectionOf($page) !== 'pages') {
		throw new ApiRouterException('Page not found', 404);
	}
	return $api->page($page);
});
