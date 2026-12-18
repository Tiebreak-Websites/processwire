<?php namespace ProcessWire;

/**
 * Blueprint items of the website
 *
 * `settings` { intro, show_images, per_page }: the website's Blueprint settings (text in the
 * request language), and `items` [ { id, name, title, summary, body, image, api } ]: its public items in their order,
 * in the request language, `api` being the item's endpoint. 404 when the Blueprint module is off
 * for the website (its blueprint page is deleted or unpublished).
 */
$blueprint = new BlueprintApi(WebsiteApi::forRequest($params['website']));
if (!$blueprint->itemsPage()) throw new ApiRouterException('Not found', 404);
return $blueprint->api->cached(fn() => ['settings' => $blueprint->api->moduleSettings(Blueprint::name), 'items' => $blueprint->items()]);
