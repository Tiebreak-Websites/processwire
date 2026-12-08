<?php namespace ProcessWire;

/**
 * An item of a collection, by name
 */
$api = WebsiteApi::forRequest($params['website']);
$collection = $api->findCollection($params['collection']);
$item = $collection ? $api->findItem($collection, $params['item']) : null;
if (!$item) throw new ApiRouterException('Item not found', 404);
return $api->item($item);
