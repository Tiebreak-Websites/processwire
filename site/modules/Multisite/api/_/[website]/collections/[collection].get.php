<?php namespace ProcessWire;

/**
 * Items of a collection
 *
 * Published items in the collection's order, `?start=0&limit=50` (limit 1-500): `total`,
 * `items` [ { id, name, title, published, modified, data } ], `data` the item's values keyed by
 * field name. With `?schema=1` also `schema`: `{ itemLabel?, titleLabel?, fields }`, the
 * items' fields in the block schema format.
 */
$query = $modules->get('Validation')->validate($input->get->getArray(), [
	'start' => 'sometimes|integer|min:0',
	'limit' => 'sometimes|integer|min:1|max:500',
]);
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params, $query) {
	$collection = $api->findCollection($params['collection']);
	if (!$collection) throw new ApiRouterException('Collection not found', 404);
	return $api->collection($collection, (int) ($query['start'] ?? 0), (int) ($query['limit'] ?? 50));
});
