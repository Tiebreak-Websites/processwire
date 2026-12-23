<?php namespace ProcessWire;

/**
 * An item of a collection, by name
 *
 * { id, name, title, published, modified, data }, `data` its values keyed by field name. With
 * `?schema=1` also `schema`: the collection's schema, `{ itemLabel?, titleLabel?, fields }`.
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params) {
	$collection = $api->findCollection($params['collection']);
	$item = $collection ? $api->findItem($collection, $params['item']) : null;
	if (!$item) throw new ApiRouterException('Item not found', 404);
	return $api->item($item, $collection->schema());
});
