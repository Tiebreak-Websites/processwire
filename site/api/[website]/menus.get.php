<?php namespace ProcessWire;

/**
 * Menus of the website
 *
 * `items` [ { name, title, api } ], `api` being the menu's endpoint (its items, nested).
 */
return ['items' => WebsiteApi::forRequest($params['website'])->menuList()];
