<?php namespace ProcessWire;

/**
 * Documents of the website, in their order
 *
 * `items` [ { id, name, title, summary, pdf, modified, api } ]: `pdf` is the PDF version (url,
 * basename, filesize, …) or null, `api` the document's endpoint (with its text). Empty when the
 * website's documents are turned off (its documents page is unpublished).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->documentList()]);
