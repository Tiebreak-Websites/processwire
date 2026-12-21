<?php namespace ProcessWire;

/**
 * Shared by the collection builder's endpoints: developers only; rule errors → 422
 *
 * @var CollectionBuilder $apiModule
 * @var User $user
 */
if (!$user->isLoggedin()) throw new ApiRouterException('Not authenticated', 401);
if (!$apiModule->canBuild()) throw new ApiRouterException('Only developers can build collections', 403);

/**
 * Run a builder call, turning its rule and not-found errors into API errors
 */
return function (callable $fn) {
	try {
		return $fn();
	} catch (WebsiteRuleException $e) {
		throw new ApiRouterException($e->getMessage(), 422, $e->errors);
	} catch (Wire404Exception $e) {
		throw new ApiRouterException($e->getMessage(), 404);
	}
};
