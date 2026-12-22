<?php namespace ProcessWire;

/**
 * Shared by the /api/network/ endpoints of the CMS app: superusers and network administrators
 * only; rule errors → 422
 *
 * $run = require __DIR__ . '/_network.php';
 * return $run(fn(Websites $websites) => …);
 */
$apiRouter = wire()->modules->get('ApiRouter');
/** @var ApiRouter $apiRouter */
$apiRouter->requireLogin();
if (!wire()->user->isSuperuser()) throw new ApiRouterException('Only network administrators manage the network', 403);

return function (callable $call) {
	try {
		return $call(Websites::instance());
	} catch (WebsiteRuleException $e) {
		throw new ApiRouterException($e->getMessage(), 422, $e->errors);
	}
};
