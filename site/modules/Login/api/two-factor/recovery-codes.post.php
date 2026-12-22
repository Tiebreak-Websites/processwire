<?php

namespace ProcessWire;

/**
 * New recovery codes
 *
 * Body: { code } a current code from the authenticator app. Replaces the recovery codes and
 * returns the new ones (shown once).
 */
/** @var User $user */
$apiRouter->requireSession();
$code = is_string($body['code'] ?? null) ? $body['code'] : '';
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->regenerateRecoveryCodes($user, $code));
