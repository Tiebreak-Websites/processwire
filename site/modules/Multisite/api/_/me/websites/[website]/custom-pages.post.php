<?php namespace ProcessWire;

/**
 * Copy a custom page (CMS app)
 *
 * Body: { from, title, name, parent? }. `from` is a custom page of the website; the copy has its
 * fields (schema), values, files and SEO, and is unpublished. `parent`: default the top of the
 * page tree. For everyone who may add pages to the website; only developers create custom pages
 * from scratch (JsonApi). 201 with { id, name, title }; `name` is made unique ("about-1").
 */
$apiRouter->requireLogin();
$websites = Websites::instance();
if ($websites->cmsWebsite((string) $params['website']) === null) throw new ApiRouterException('Website not found', 404);
$data = $modules->get('Validation')->validate($body, [
	'from' => 'required|integer|min:1',
	'title' => 'required|string|max:255',
	'name' => 'required|string|max:128',
	'parent' => 'integer|min:1',
]);
$website = $pages->get('parent=1, template=website, include=all, name=' . $sanitizer->pageName((string) $params['website']));
$source = $pages->get('id=' . (int) $data['from'] . ', include=all');
if (!$source->id || $websites->websiteOf($source)?->id !== $website->id) {
	throw new ApiRouterException('Unknown custom page', 422, ['from' => 'Not a page of this website']);
}
$parent = isset($data['parent']) ? $pages->get('id=' . (int) $data['parent'] . ', include=all') : null;
try {
	$copy = $websites->copyCustomPage($source, trim($data['title']), $data['name'], $parent);
} catch (WebsiteRuleException $e) {
	throw new ApiRouterException($e->getMessage(), 422, $e->errors);
} catch (WirePermissionException $e) {
	throw new ApiRouterException($e->getMessage(), 403);
}
$apiRouter->json(['id' => $copy->id, 'name' => $copy->name, 'title' => (string) $copy->getUnformatted('title')], 201);
