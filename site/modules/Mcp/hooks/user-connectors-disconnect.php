<?php

namespace ProcessWire;

/**
 * Hook: mcp/user-connectors-disconnect
 *
 * Disconnect the apps an admin checked under Connected apps on the user's "AI & MCP" tab
 * (mcp/user-connectors-tab).
 */

return [
	'hook' => 'ProcessPageEdit::processInput',
	'handler' => function (HookEvent $event) {
		if ((int) $event->arguments(1) > 0) return; // nested wrappers
		$wire = $event->wire();
		$user = $event->object->getPage();
		if (!$user instanceof User || !$wire->user->hasPermission('user-admin') || !$wire->modules->isInstalled('Oauth')) return;
		$ids = $wire->input->post('_mcp_disconnect');
		if (!is_array($ids) || !count($ids)) return;
		/** @var Oauth $oauth */
		$oauth = $wire->modules->get('Oauth');
		$n = 0;
		foreach ($ids as $id) if ($oauth->disconnect((int) $id, $user)) $n++;
		$event->object->message(sprintf(_n('Disconnected %d app', 'Disconnected %d apps', $n), $n));
	},
];
