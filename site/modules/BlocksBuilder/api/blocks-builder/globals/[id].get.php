<?php namespace ProcessWire;

/**
 * One global with its schema (developers)
 *
 * `{ id, name, title, published, hidden, website, filled, schema: { fields } }`.
 */

// site/modules/BlocksBuilder/api/blocks-builder/globals/[id].get.php → GET /api/blocks-builder/globals/{id}/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/../_builder.php';
return $run(fn() => $apiModule->globalInfo($apiModule->getGlobal((int) $params['id'])));
