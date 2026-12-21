<?php namespace ProcessWire;

/**
 * Delete a global (developers)
 *
 * Moves it to the trash, with its values: front ends asking for it get a 404.
 */

// site/modules/BlocksBuilder/api/blocks-builder/globals/[id].delete.php → DELETE /api/blocks-builder/globals/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(function () use ($apiModule, $params) {
	$apiModule->deleteGlobal($apiModule->getGlobal((int) $params['id']));
	return ['deleted' => true];
});
