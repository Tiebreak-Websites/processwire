<?php

namespace ProcessWire;

/**
 * Email me a login link
 *
 * Body: { email, app: "cms" | "admin", redirect? } (redirect: a path in the app to open after
 * logging in). Sends a one-time link if a user who may log in has this address. The answer is
 * the same either way.
 */
$data = $modules->get('Validation')->validate($body, [
	'email' => 'required|email|max:255',
	'app' => 'required|in:cms,admin',
	'redirect' => 'nullable|string|max:255',
]);
$run = require dirname(__DIR__) . '/_run.php';
$run(fn(Login $login) => $login->links()->send($data['email'], $data['app'], (string) ($data['redirect'] ?? '')));
return ['success' => true, 'message' => 'If this address belongs to an account, we sent it a login link.'];
