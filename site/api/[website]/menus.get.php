<?php namespace ProcessWire;

/**
 * Menus of the website
 *
 * `items` [ { name, title, api } ], `api` being the menu's endpoint (its items, nested).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->menuList()]);
