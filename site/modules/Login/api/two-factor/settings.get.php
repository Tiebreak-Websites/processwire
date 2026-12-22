<?php

namespace ProcessWire;

/**
 * My two-factor authentication
 *
 * enabled: "authenticator", "email" or null; other: the title of another module's method
 * (changed only in the admin); methods: those that can be turned on; recoveryCodesLeft.
 */
/** @var User $user */
$apiRouter->requireSession();
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->twoFactor()->status($user));
