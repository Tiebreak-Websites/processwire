<?php

namespace ProcessWire;

/**
 * Ability: multisite/websites-list
 *
 * A short summary of each website, light with hundreds of them; multisite/websites-get has what
 * one website holds.
 */
return [
	'label' => 'List my websites',
	'description' => 'The websites of this CMS network that you work on: name (use it in the other tools), title, published, hidden and your role on each (admin or editor). Start here, then read what a website has (languages, page templates, collections, menus, globals, data tables, documents, block types) with get_website.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'list_websites', 'title' => 'List my websites'],
	'input' => ['type' => 'object', 'properties' => new \stdClass(), 'additionalProperties' => false],
	'execute' => function () {
		$items = [];
		foreach (Websites::instance()->cmsWebsites() as $w) {
			$items[] = array_intersect_key($w, array_flip(['name', 'title', 'role', 'published', 'hidden']));
		}
		return ['items' => $items];
	},
];
