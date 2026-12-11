<?php namespace ProcessWire;

/**
 * A document, by name
 *
 * { id, name, title, summary, body, pdf, seo, modified }: body is rich text (HTML), pdf the PDF
 * version (url, basename, filesize, …) or null, seo { title, description, image }.
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params) {
	$document = $api->findDocument($params['document']);
	if (!$document) throw new ApiRouterException('Document not found', 404);
	return $api->document($document);
});
