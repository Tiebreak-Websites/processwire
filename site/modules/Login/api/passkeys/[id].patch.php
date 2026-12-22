<?php

namespace ProcessWire;

/**
 * Rename a passkey
 *
 * Body: { name }. One of the logged-in user's passkeys.
 */
/** @var User $user */
$apiRouter->requireSession();
$name = is_string($body['name'] ?? null) ? $body['name'] : '';
$run = require dirname(__DIR__) . '/_run.php';
return $run(fn(Login $login) => $login->passkeys()->rename($user, (int) $params['id'], $name));
