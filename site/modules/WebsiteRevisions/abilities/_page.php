<?php

namespace ProcessWire;

/**
 * Shared by the revision abilities: the module, the page by ID, and its errors as ability
 * errors (unknown → 404, not editable → 403, refused values → 422)
 */
return function (int $id, callable $fn) {
	/** @var WebsiteRevisions $revisions */
	$revisions = wire()->modules->get('WebsiteRevisions');
	try {
		return $fn($revisions, $revisions->page($id));
	} catch (JsonApiException $e) {
		throw new \Abilities\AbilityException($e->getMessage(), $e->getCode() === 422 ? 'invalid_input' : 'failed', $e->getCode(), $e->errors);
	} catch (WirePermissionException $e) {
		throw new \Abilities\AbilityException($e->getMessage(), 'forbidden', 403);
	} catch (Wire404Exception $e) {
		throw new \Abilities\AbilityException($e->getMessage(), 'not_found', 404);
	}
};
