<?php namespace ProcessWire;

/**
 * Pages of the website as routes
 *
 * All published, non-hidden pages in tree order: id, name, template, title, path (current
 * language), paths (every language), parentId (null for top-level pages). The home page's
 * path is "/".
 */
return ['items' => WebsiteApi::forRequest($params['website'])->routes()];
