<?php namespace ProcessWire;

/**
 * Existing fields a collection can use (developers)
 *
 * Every field of a kind the builder knows, as a field definition (the block builder's format)
 * with `type` (its Fieldtype) and `usedBy` (the templates using it). System and core CMS
 * fields are left out; field groups (FieldsetPage fields) have kind `group`.
 */

// site/modules/CollectionBuilder/api/collection-builder/fields.get.php → GET /api/collection-builder/fields/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
return $run(fn() => ['items' => $apiModule->fields()->available()]);
