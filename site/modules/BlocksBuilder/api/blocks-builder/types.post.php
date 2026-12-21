<?php namespace ProcessWire;

/**
 * Create a block type (developers)
 *
 * A `block` page under the website's `blocks/`, without fields (they are set next with
 * PATCH). `name` (its type name in the API) defaults to one made from the title. 201 with the
 * block type (as GET types/{id}/).
 */

// site/modules/BlocksBuilder/api/blocks-builder/types.post.php → POST /api/blocks-builder/types/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'title' => 'required|string|max:255',
	'name' => 'sometimes|string|max:128',
]);
$type = $run(fn() => $apiModule->create($apiModule->website((string) $data['website']), (string) $data['title'], (string) ($data['name'] ?? '')));
$apiRouter->json($apiModule->type($type), 201);
