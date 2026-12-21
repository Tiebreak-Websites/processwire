<?php

namespace ProcessWire;

/**
 * Rename an API key
 *
 * Body: { name }. One of the logged-in user's keys. Returns the key's data.
 */
$name = is_string($body['name'] ?? null) ? $body['name'] : '';
$run = require dirname(__DIR__) . '/_api-keys.php';
return $run(fn(Auth $auth, User $user) => $auth->renameApiKey($user, (int) $params['id'], $name));
