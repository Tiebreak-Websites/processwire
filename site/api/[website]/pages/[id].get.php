<?php namespace ProcessWire;

/**
 * A page with its fields and blocks
 *
 * The route properties plus `fields` (the page's fields except title and blocks, JsonApi
 * format) and `blocks`: [ { id, type, data } ], `type` being the block type's name and
 * `data` its values in the request language, filtered through the block type's schema.
 */
$api = WebsiteApi::forRequest($params['website']);
$page = ctype_digit((string) $params['id']) ? $pages->get((int) $params['id']) : null;
if (!$page || !$page->id || !$api->isPublic($page) || Websites::instance()->sectionOf($page) !== 'pages') {
	throw new ApiRouterException('Page not found', 404);
}
return $api->page($page);
