<?php

namespace ProcessWire;

/**
 * Log in with a login link
 *
 * Body: { token, app: "cms" | "admin" }. Uses the link (once) and logs in, answering as
 * POST /api/auth/login/ plus redirect (the path asked for with the link). Users with 2FA get
 * the 2FA step instead: { authenticated: false, twoFactor: {…} }, then POST /api/login/two-factor/.
 * 401 when the link expired or was used.
 */
$token = is_string($body['token'] ?? null) ? $body['token'] : '';
$app = is_string($body['app'] ?? null) ? $body['app'] : 'cms';
$run = require __DIR__ . '/_run.php';
return $run(function (Login $login) use ($token, $app) {
	$link = $login->links()->redeem($token, $app);
	return $login->finish($link['user'], 'link') + ['redirect' => $link['redirect'] ?: null];
});
