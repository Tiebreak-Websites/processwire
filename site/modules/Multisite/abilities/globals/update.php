<?php

namespace ProcessWire;

/**
 * Ability: multisite/globals-update
 */
$globals = require __DIR__ . '/_globals.php';
return [
	'label' => 'Update a global',
	'description' => 'Change the values of a global of a website (content the whole website shares: header, footer, contact details), its title, published or hidden. `values` are merged by field name into the stored ones (null removes a value); they use the format of multisite/globals-get and are checked against the global\'s schema (422 with errors keyed "json_data.{field}"). Images and files are referenced by the names of files already uploaded to the global. Its fields (schema) and name are built by developers in the CMS, not here. Returns the global.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'update_global', 'title' => 'Update a global'],
	'annotations' => ['idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'global'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'global' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Global name (its API path globals/{name}/, e.g. "footer")'],
			'values' => [
				'type' => 'object',
				'description' => 'Values by field name, merged into the stored ones; null removes one. An object is merged with the stored object (translations: a language left out keeps its text; a field group: its fields). Translatable text: { language: text } or a string (the default language)',
			],
			'title' => ['description' => 'Title: a string (default language) or { language name: text }'],
			'published' => ['type' => 'boolean', 'description' => 'Published (public on the website) or not'],
			'hidden' => ['type' => 'boolean', 'description' => 'Hidden: only front ends in development mode get it'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($globals) {
		$global = $globals->global($globals->website($input['website']), $input['global']);
		$fields = [];
		if (isset($input['title'])) $fields['title'] = $input['title'];
		if (isset($input['values'])) {
			$values = $globals->values($global);
			foreach ((array) $input['values'] as $name => $value) {
				$name = (string) $name;
				if ($value === null) {
					unset($values[$name]);
				} else if (is_array($value) && !array_is_list($value) && is_array($values[$name] ?? null) && !array_is_list($values[$name])) {
					// Translations and field groups: what is left out stays
					$values[$name] = array_replace($values[$name], $value);
				} else {
					$values[$name] = $value;
				}
			}
			$fields['json_data'] = $values ? json_encode($values, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '';
		}
		$body = array_filter([
			'published' => $input['published'] ?? null,
			'hidden' => $input['hidden'] ?? null,
			'fields' => $fields ?: null,
		], fn($v) => $v !== null);
		if (!$body) return $globals->data($global);
		$globals->write(fn(JsonApi $api) => $api->updatePage($global, $body));
		return $globals->data(wire()->pages->getFresh($global->id));
	},
];
