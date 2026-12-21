<?php

namespace ProcessWire;

/**
 * My API keys
 *
 * `items`: the logged-in user's personal API keys, newest first: id, name, hint (pwk_…AbCd),
 * created, lastUsed, expires (ISO 8601 or null) and expired. The keys themselves are never
 * returned: only their hashes are stored.
 */
$run = require __DIR__ . '/_api-keys.php';
return $run(fn(Auth $auth, User $user) => ['items' => $auth->apiKeys($user)]);
