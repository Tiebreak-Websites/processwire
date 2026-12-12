<?php

namespace ProcessWire;

/**
 * Hook: oauth/well-known-authorization-server-path
 *
 * GET /.well-known/oauth-authorization-server/{path} and /.well-known/openid-configuration:
 * clients that build the metadata URL from the MCP server's URL (RFC 8414 path insertion) or
 * try OpenID discovery get the same authorization server metadata.
 */

return [
	'hook' => ['/.well-known/oauth-authorization-server/(path:.+)', '/.well-known/openid-configuration'],
	'type' => 'method',
	'handler' => function (HookEvent $event) {
		header('Access-Control-Allow-Origin: *');
		header('Cache-Control: public, max-age=3600');
		/** @var Oauth $oauth */
		$oauth = $event->wire()->modules->get('Oauth');
		return $oauth->serverMetadata();
	},
];
