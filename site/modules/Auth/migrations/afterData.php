<?php

namespace ProcessWire;

/**
 * Auth config migration hook: add the API keys repeater (api_keys) to every user template
 *
 * Runs on every migration, so it is idempotent.
 */

$rm = rockmigrations();

foreach (wire()->config->userTemplateIDs as $id) {
	$template = wire()->templates->get((int) $id);
	if (!$template) continue;
	$rm->addFieldToTemplate(Auth::apiKeysField, $template);

	// Until Auth 208 a user had one key, its hash in api_key on the user template: move each
	// into an item of api_keys (same hash, so it keeps working), then take api_key off the template
	if (!$template->fieldgroup->hasField(Auth::apiKeyField)) continue;
	foreach (wire()->users->find("template=$template, " . Auth::apiKeyField . "!='', include=all") as $user) {
		$user->of(false);
		$item = $user->get(Auth::apiKeysField)->getNewItem();
		$item->set(Auth::apiKeyNameField, 'API key');
		$item->set(Auth::apiKeyField, (string) $user->getUnformatted(Auth::apiKeyField));
		$item->save();
		$user->save(Auth::apiKeysField, ['quiet' => true]);
		wire()->log->save('auth-api-keys', "Moved the API key of user $user->name into api_keys");
	}
	$rm->removeFieldFromTemplate(Auth::apiKeyField, $template);
}
