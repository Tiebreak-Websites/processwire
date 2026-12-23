<?php namespace ProcessWire;

/**
 * The collections of a website, or of every website (developers)
 *
 * `?website={name}` (none: every website's, to copy fields from): `{ items: [ { id, name, title,
 * published, hidden, website, items, itemLabel, titleLabel, columns, schema } ] }` (`items`: number of
 * items; `schema`: `{ fields }`, site/modules/Multisite/classes/BlockSchema.php). Their items are
 * read and written through JsonApi (`json_data`, `images`, `files`).
 */

// site/modules/BlocksBuilder/api/collections.get.php → GET /api/blocks-builder/collections/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$website = (string) $input->get->text('website');
return $run(fn() => ['items' => $apiModule->collections($website === '' ? null : $apiModule->website($website))]);
