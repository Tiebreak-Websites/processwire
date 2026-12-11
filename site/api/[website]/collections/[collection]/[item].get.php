<?php namespace ProcessWire;

/**
 * An item of a collection, by name
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params) {
	$collection = $api->findCollection($params['collection']);
	$item = $collection ? $api->findItem($collection, $params['item']) : null;
	if (!$item) throw new ApiRouterException('Item not found', 404);
	return $api->item($item);
});
