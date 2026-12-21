<?php

namespace ProcessWire;

/**
 * Revoke an API key
 *
 * One of the logged-in user's keys: it stops working at once.
 */
$run = require dirname(__DIR__) . '/_api-keys.php';
$run(fn(Auth $auth, User $user) => $auth->deleteApiKey($user, (int) $params['id']));
return ['success' => true];
