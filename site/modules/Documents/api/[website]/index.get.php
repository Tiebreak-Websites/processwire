<?php namespace ProcessWire;

/**
 * Documents of the website, in their order
 *
 * `items` [ { id, name, title, summary, pdf, published, modified, api } ]: `pdf` is the PDF version
 * (url, basename, filesize, …) or null, `api` the document's endpoint (with its text). Empty when
 * the website's documents are turned off (its documents page is deleted or unpublished).
 */
$documents = new DocumentsApi(WebsiteApi::forRequest($params['website']));
return $documents->api->cached(fn() => ['items' => $documents->documents()]);
