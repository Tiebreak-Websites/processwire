<?php

namespace ProcessWire;

/**
 * Make an API key
 *
 * Body: { name, expiresInDays? } (name: where it is used, at most 100 characters;
 * expiresInDays: 30, 90 or 365, or null: never). Returns the key's data plus `key`, the key
 * itself (201): it is shown this once.
 */
$days = $body['expiresInDays'] ?? null;
if ($days !== null && !in_array($days, [30, 90, 365], true)) {
	throw new ApiRouterException('Choose 30, 90 or 365 days, or no expiry', 422, ['expiresInDays' => 'One of 30, 90, 365 or null']);
}
$name = is_string($body['name'] ?? null) ? $body['name'] : '';
$run = require __DIR__ . '/_api-keys.php';
$key = $run(fn(Auth $auth, User $user) => $auth->createApiKey($user, $name, $days ? time() + $days * 86400 : null));
$apiRouter->json($key, 201);
