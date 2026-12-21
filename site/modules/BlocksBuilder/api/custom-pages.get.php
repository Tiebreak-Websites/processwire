<?php namespace ProcessWire;

/**
 * The custom pages of a website (developers): to copy fields from
 *
 * `?website={name}`: `{ items: [ { id, name, title, path, published, hidden, website, filled, schema } ] }`
 * in page tree order (`path`: in the website, "/pricing/"; `filled`: names of fields with a
 * value; `schema`: `{ fields }`, site/modules/Multisite/classes/BlockSchema.php). Their values are read and
 * written through JsonApi (`json_data`, `images`, `files`), as any page's.
 */

// site/modules/BlocksBuilder/api/custom-pages.get.php → GET /api/blocks-builder/custom-pages/

/** @var BlocksBuilder $apiModule */
$run = require __DIR__ . '/_builder.php';
$website = (string) $input->get->text('website');
if ($website === '') throw new ApiRouterException('website is required', 422, ['website' => 'Required']);
return $run(fn() => ['items' => $apiModule->customPages($apiModule->website($website))]);
