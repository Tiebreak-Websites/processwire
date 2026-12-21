<?php

namespace ProcessWire;

/**
 * Hook: multisite/admin-network-settings-notice
 *
 * Editing the home page (the network settings) in the admin: a warning that its brand name,
 * CMS theme, accent color and sidebar color are read when the CMS app is built (GET /api/cms/settings/,
 * cms/vite.config.ts), so a change shows only after the CMS app is restarted or redeployed.
 */

return [
	'hook' => 'ProcessPageEdit::buildForm',
	'handler' => function (HookEvent $event) {
		$process = $event->object;
		if(!$process instanceof ProcessPageEdit || $process->getPage()->id !== 1) return;
		$process->warning(
			'The brand name, CMS theme, accent color and sidebar color are built into the CMS app and its documentation: a change shows there ' .
			'only after the CMS app is restarted (development: ddev restart) or redeployed (production).'
		);
	},
];
