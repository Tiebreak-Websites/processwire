<?php namespace ProcessWire;

/**
 * Change a collection (developers)
 *
 * `{ title?, itemLabel?, titleLabel?, columns?: [field names], fields?: [block field definitions] }`:
 * `fields` is the whole schema in order (site/modules/Multisite/classes/BlockSchema.php). The
 * items' values stay, by field name; values of removed fields disappear from the API at once.
 * 422 with errors keyed by path ("fields.2.kind"). Returns the collection (as GET).
 */

// site/modules/BlocksBuilder/api/collections/[id].patch.php → PATCH /api/blocks-builder/collections/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'title' => 'sometimes|string|max:255',
	'itemLabel' => 'sometimes|string|max:255',
	'titleLabel' => 'sometimes|string|max:255',
	'columns' => 'sometimes|array',
	'columns.*' => 'string',
	'fields' => 'sometimes|array',
]);
// Field definitions are checked by BlockSchema, with their nesting
if (array_key_exists('fields', $data)) $data['fields'] = is_array($body['fields'] ?? null) ? $body['fields'] : [];
return $run(function () use ($apiModule, $params, $data) {
	$collection = $apiModule->getCollection((int) $params['id']);
	$apiModule->updateCollection($collection, $data);
	return $apiModule->collectionInfo($apiModule->getCollection($collection->id));
});
