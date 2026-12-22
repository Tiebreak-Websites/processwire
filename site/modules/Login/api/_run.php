<?php

namespace ProcessWire;

/**
 * Shared by the Login module's endpoints: run a call to the module and turn LoginException
 * into the API's error ({ success: false, message }, with its status)
 *
 * $run = require __DIR__ . '/_run.php';
 * return $run(fn(Login $login) => $login->methods());
 */

return function (callable $call) {
	/** @var Login $login */
	$login = wire()->modules->get('Login');
	try {
		return $call($login);
	} catch (LoginException $e) {
		throw new ApiRouterException($e->getMessage(), $e->getCode() ?: 400, $e->errors);
	}
};
