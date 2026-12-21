<?php

namespace ProcessWire;

/**
 * Field api_keys
 *
 * The user's personal API keys (pwk_…), one repeater item per key: its name, the SHA-256 hash
 * of the key (the key itself is never stored), its last 4 characters, an optional expiry date
 * and when it was last used. Added to the user template(s) in ../afterData.php. Never edited
 * as a repeater: the user editor replaces it with a list of keys, Revoke checkboxes and a
 * "New key" form (Auth::hookApiKeyForm), and the CMS app manages the user's own keys
 * (/api/me/api-keys/).
 */
return [
	'type' => 'repeater',
	'label' => 'API keys',
	'description' => 'Personal API keys for MCP clients, scripts and integrations. Requests with a key act as this user.',
	'icon' => 'key',
	'fields' => ['api_key_name', 'api_key', 'api_key_hint', 'api_key_expires', 'api_key_used'],
	'repeaterTitle' => '{api_key_name}',
	'repeaterDepth' => 0,
	'familyFriendly' => 0,
	'flags' => 0,
];
