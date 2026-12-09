<?php namespace ProcessWire;

/**
 * Website
 *
 * Name, title, front-end URL, languages (default first), settings (fields added to the
 * website template in the admin), then the URLs of its endpoints: pages, menus,
 * collections, blocks and any other top-level endpoint in site/api/[website]/ (new ones
 * appear on their own). `?lang` must be one of the website's languages; without it, the
 * website's default language.
 */
$api = WebsiteApi::forRequest($params['website']);
return $api->info() + $api->links();
