<?php

namespace ProcessWire;

/**
 * Turn on email codes
 *
 * Body: { code } from the email sent by POST /api/login/two-factor/email/.
 */
/** @var User $user */
$apiRouter->requireSession();
$code = is_string($body['code'] ?? null) ? $body['code'] : '';
$run = require dirname(__DIR__, 2) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->enableEmail($user, $code));
