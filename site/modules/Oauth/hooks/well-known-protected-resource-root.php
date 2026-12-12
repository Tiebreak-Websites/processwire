<?php

namespace ProcessWire;

/**
 * Hook: oauth/well-known-protected-resource-root
 *
 * GET /.well-known/oauth-protected-resource (no path): some MCP clients ask here first. The
 * site has one MCP server, so its metadata (resource /api/mcp/) answers.
 */

return [
	'hook' => '/.well-known/oauth-protected-resource',
	'type' => 'method',
	'handler' => function (HookEvent $event) {
		/** @var Oauth $oauth */
		$oauth = $event->wire()->modules->get('Oauth');
		$meta = $oauth->resourceMetadata(rtrim($event->wire()->config->urls->root, '/') . '/api/mcp/');
		if (!$meta) return false;
		header('Access-Control-Allow-Origin: *');
		return $meta;
	},
];
