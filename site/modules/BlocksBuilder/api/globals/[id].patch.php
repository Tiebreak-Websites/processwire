<?php namespace ProcessWire;

/**
 * Change a global (developers)
 *
 * `{ title?, name?, fields?: [block field definitions] }`: `fields` is the whole schema in order
 * (site/modules/Multisite/classes/BlockSchema.php). Its values stay, by field name; values of removed fields
 * disappear from the API at once. 422 with errors keyed by path ("fields.2.kind").
 * Returns the global (as GET).
 */

// site/modules/BlocksBuilder/api/globals/[id].patch.php → PATCH /api/blocks-builder/globals/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'title' => 'sometimes|string|max:255',
	'name' => 'sometimes|string|max:128',
	'fields' => 'sometimes|array',
]);
// Field definitions are checked by BlockSchema, with their nesting
if (array_key_exists('fields', $data)) $data['fields'] = is_array($body['fields'] ?? null) ? $body['fields'] : [];
return $run(function () use ($apiModule, $params, $data) {
	$global = $apiModule->getGlobal((int) $params['id']);
	$apiModule->updateGlobal($global, $data);
	return $apiModule->globalInfo($apiModule->getGlobal($global->id));
});
