<?php namespace ProcessWire;

/**
 * Website, menus and routes in one call
 *
 * What a front end needs on every page and to build: the website (as `GET /api/{website}/`),
 * all menus (nested) and all public pages as routes in tree order, with their path in each
 * language: use `routes` for Astro's getStaticPaths().
 */
return WebsiteApi::forRequest($params['website'])->common();
