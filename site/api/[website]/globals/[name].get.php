<?php namespace ProcessWire;

/**
 * A global
 *
 * { name, title, data }: `data` keyed by the global's field names, as a block's (text in the
 * request language, page references, files). With `?schema=1` also `schema`: its fields, as a
 * block type's in blocks/.
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params) {
	$global = $api->findGlobal($params['name']);
	if (!$global) throw new ApiRouterException('Global not found', 404);
	return $api->globalData($global);
});
