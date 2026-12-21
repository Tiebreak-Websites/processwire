<?php namespace ProcessWire;

/**
 * Pages of the website
 *
 * `total` and `items`: every published, non-hidden page in tree order (hidden ones too in
 * development with ?env=dev: WebsiteApi::showsHidden()), each with id, name, template,
 * title, path (current language; the home page is "/"), paths (every language), parentId
 * (null for top-level pages), depth (0 = top level), published, modified, link (its address on the
 * website, null when the website has no URL) and api (its endpoint).
 *
 * `?path=/about/team/` returns that one page instead, as `GET /api/{website}/pages/{id}/`:
 * its path in the website ("/" is the home page; slashes optional) or its full ProcessWire
 * path ("/example/pages/about/team/").
 */
$query = $modules->get('Validation')->validate($input->get->getArray(), [
	'path' => 'sometimes|string|max:2048',
]);
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($query) {
	if (isset($query['path'])) {
		$page = $api->findByPath((string) $query['path']);
		if (!$page) throw new ApiRouterException('Page not found', 404);
		return $api->page($page);
	}
	$items = $api->routes();
	return ['total' => count($items), 'items' => $items];
});
