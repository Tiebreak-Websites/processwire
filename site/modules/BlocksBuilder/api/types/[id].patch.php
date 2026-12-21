<?php namespace ProcessWire;

/**
 * Change a block type (developers)
 *
 * `{ title?, fields?: [block field definitions] }`: `fields` is the whole schema in order
 * (site/modules/Multisite/classes/BlockSchema.php). Blocks keep their values by field name; values of removed
 * fields disappear from the API at once. 422 with errors keyed by path ("fields.2.kind").
 * Returns the block type (as GET).
 */

// site/modules/BlocksBuilder/api/types/[id].patch.php → PATCH /api/blocks-builder/types/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'title' => 'sometimes|string|max:255',
	'fields' => 'sometimes|array',
]);
// Field definitions are checked by BlockSchema, with their nesting
if (array_key_exists('fields', $data)) $data['fields'] = is_array($body['fields'] ?? null) ? $body['fields'] : [];
return $run(function () use ($apiModule, $params, $data) {
	$type = $apiModule->getType((int) $params['id']);
	$apiModule->update($type, $data);
	return $apiModule->type($apiModule->getType($type->id));
});
