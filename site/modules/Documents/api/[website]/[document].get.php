<?php namespace ProcessWire;

/**
 * A document, by name
 *
 * { id, name, title, summary, body, pdf, seo, published, modified }: body is rich text (HTML), pdf
 * the PDF version (url, basename, filesize, …) or null, seo { title, description, image }.
 */
$documents = new DocumentsApi(WebsiteApi::forRequest($params['website']));
return $documents->api->cached(function () use ($documents, $params) {
	$document = $documents->find($params['document']);
	if (!$document) throw new ApiRouterException('Document not found', 404);
	return $documents->document($document);
});
