<?php namespace ProcessWire;

/**
 * Change a collection (developers)
 *
* `{ title?, itemLabel? (the item template's label), columns?: [field names], fields?: [field definitions] }`. `fields` is the whole
 * list in order: definitions with `new: true` create fields, others use existing fields,
 * fields left out are removed from the item template with their values (fields themselves
 * are never deleted). Checked first; nothing changes on 422 (errors keyed "fields.2.name").
 * Returns the collection (as GET).
 */

// site/modules/CollectionBuilder/api/collection-builder/collections/[id].patch.php → PATCH /api/collection-builder/collections/{id}/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'title' => 'sometimes|string|max:255',
	'itemLabel' => 'sometimes|string|max:255',
	'columns' => 'sometimes|array',
	'columns.*' => 'string',
	'fields' => 'sometimes|array',
]);
// Field definitions are checked by the builder (CollectionFields::check), with their nesting
if (array_key_exists('fields', $data)) $data['fields'] = is_array($body['fields'] ?? null) ? $body['fields'] : [];
return $run(function () use ($apiModule, $params, $data) {
	$collection = $apiModule->getCollection((int) $params['id']);
	$apiModule->update($collection, $data);
	return $apiModule->collection($apiModule->getCollection($collection->id));
});
