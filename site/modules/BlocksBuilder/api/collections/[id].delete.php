<?php namespace ProcessWire;

/**
 * Delete an empty collection (developers)
 *
 * Moves it to the trash. 422 when it has items.
 */

// site/modules/BlocksBuilder/api/collections/[id].delete.php → DELETE /api/blocks-builder/collections/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(function () use ($apiModule, $params) {
	$apiModule->deleteCollection($apiModule->getCollection((int) $params['id']));
	return ['deleted' => true];
});
