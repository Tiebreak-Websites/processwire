<?php namespace ProcessWire;

/**
 * A menu
 *
 * Its items, nested: { id, title, url, page, external, newTab, children }. `url` is the linked
 * page's path or the address; items linking to pages the public can't see are left out.
 */
return WebsiteApi::forRequest($params['website'])->cached(function (WebsiteApi $api) use ($params) {
	$menu = $api->findMenu($params['menu']);
	if (!$menu) throw new ApiRouterException('Menu not found', 404);
	return ['name' => $menu->name, 'items' => $api->menuItems($menu)];
});
