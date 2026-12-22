<?php

namespace ProcessWire;

/**
 * Turn off two-factor authentication
 *
 * Body: { code } a current code (app, email from POST /api/login/two-factor/code/, or a
 * recovery code). Returns the 2FA settings.
 */
/** @var User $user */
$apiRouter->requireSession();
$code = is_string($body['code'] ?? null) ? $body['code'] : '';
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->disable($user, $code));
