<?php namespace ProcessWire;

/**
 * Change a custom page's fields (developers)
 *
 * `{ fields: [block field definitions] }`: the whole schema in order
 * (site/modules/Multisite/classes/BlockSchema.php); to copy another page's fields, send its `schema.fields`.
 * Its values stay, by field name; values of removed fields disappear from the API at once.
 * 422 with errors keyed by path ("fields.2.kind"). Returns the page (as GET). Title, name and
 * status are the page's own: JsonApi.
 */

// site/modules/BlocksBuilder/api/custom-pages/[id].patch.php → PATCH /api/blocks-builder/custom-pages/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
$modules->get('Validation')->validate($body, [
	'fields' => 'present|array',
]);
// Field definitions are checked by BlockSchema, with their nesting
$data = ['fields' => is_array($body['fields'] ?? null) ? $body['fields'] : []];
return $run(function () use ($apiModule, $params, $data) {
	$page = $apiModule->getCustomPage((int) $params['id']);
	$apiModule->updateCustomPage($page, $data);
	return $apiModule->customPageInfo($apiModule->getCustomPage($page->id));
});
