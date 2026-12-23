<?php namespace ProcessWire;

/**
 * Create a collection (developers)
 *
 * A `collection` page under the website's `collections/`. `name` (its name in the API) defaults
 * to one made from the title; `itemLabel` and `titleLabel` are what one item and its title are
 * called, `columns` the table columns, `fields` the items' fields (all can follow with PATCH).
 * 201 with the collection (as GET collections/{id}/).
 */

// site/modules/BlocksBuilder/api/collections.post.php → POST /api/blocks-builder/collections/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'title' => 'required|string|max:255',
	'name' => 'sometimes|string|max:128',
	'itemLabel' => 'sometimes|string|max:255',
	'titleLabel' => 'sometimes|string|max:255',
	'columns' => 'sometimes|array',
	'columns.*' => 'string',
	'fields' => 'sometimes|array',
]);
// Field definitions are checked by BlockSchema, with their nesting
if (array_key_exists('fields', $data)) $data['fields'] = is_array($body['fields'] ?? null) ? $body['fields'] : [];
$collection = $run(fn() => $apiModule->createCollection(
	$apiModule->website((string) $data['website']),
	(string) $data['title'],
	(string) ($data['name'] ?? ''),
	array_intersect_key($data, array_flip(['itemLabel', 'titleLabel', 'columns', 'fields'])),
));
$apiRouter->json($apiModule->collectionInfo($collection), 201);
