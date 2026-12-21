<?php namespace ProcessWire;

/**
 * Item templates a new collection can use (developers)
 *
 * Templates tagged "collections" (Websites::itemTemplateTag: the builder tags the templates
 * it makes, a template made in the admin is tagged by hand in Setup → Templates):
 * `{ items: [ { name, label, fields, usedBy } ] }` (`fields`: number of fields, `usedBy`: the
 * collections using it, as "website/collection").
 */

// site/modules/CollectionBuilder/api/collection-builder/templates.get.php → GET /api/collection-builder/templates/

/** @var CollectionBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
return $run(fn() => ['items' => $apiModule->templates()]);
