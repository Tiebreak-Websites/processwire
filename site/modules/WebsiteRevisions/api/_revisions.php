<?php namespace ProcessWire;

/**
 * Shared by the revision endpoints: logged-in users; the page from the URL (404 if it has no
 * revisions, 403 if the user may not edit it); JsonApi's 422 as 422
 *
 * @var WebsiteRevisions $apiModule
 * @var User $user
 * @var array $params
 */
if (!$user->isLoggedin()) throw new ApiRouterException('Not authenticated', 401);

/**
 * Run a call with the page of the URL, turning its errors into API errors
 */
return function (callable $fn) use ($apiModule, $params) {
	try {
		return $fn($apiModule->page((int) $params['page']));
	} catch (JsonApiException $e) {
		throw new ApiRouterException($e->getMessage(), $e->getCode(), $e->errors);
	} catch (WirePermissionException $e) {
		throw new ApiRouterException($e->getMessage(), 403);
	} catch (Wire404Exception $e) {
		throw new ApiRouterException($e->getMessage(), 404);
	}
};
