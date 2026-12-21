<?php namespace ProcessWire;

/**
 * A blueprint item
 *
 * { id, name, title, summary, body, image }: a public item by name, in the request language.
 */
$blueprint = new BlueprintApi(WebsiteApi::forRequest($params['website']));
return $blueprint->api->cached(function () use ($blueprint, $params) {
	$item = $blueprint->item($params['name']);
	if (!$item) throw new ApiRouterException('Item not found', 404);
	return $item->toApi($blueprint->api);
});
