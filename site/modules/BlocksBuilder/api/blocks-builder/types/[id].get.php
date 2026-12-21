<?php namespace ProcessWire;

/**
 * One block type with its schema (developers)
 *
 * `{ id, name, title, published, website, usage, schema: { fields } }`.
 */

// site/modules/BlocksBuilder/api/blocks-builder/types/[id].get.php → GET /api/blocks-builder/types/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(fn() => $apiModule->type($apiModule->getType((int) $params['id'])));
