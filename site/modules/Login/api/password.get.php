<?php

namespace ProcessWire;

/**
 * Changing my password or email address
 *
 * currentRequired: whether POST /api/login/password/ and /api/login/email/ need the current password. Not for 15
 * minutes after logging in with a passkey or a login link.
 */
/** @var User $user */
$apiRouter->requireLogin();
$run = require __DIR__ . '/_run.php';
return $run(fn(Login $login) => ['currentRequired' => $login->account()->currentRequired($user)]);
