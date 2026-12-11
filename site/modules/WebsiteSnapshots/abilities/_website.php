<?php

namespace ProcessWire;

/**
 * Shared by the snapshot abilities: the module, the website by name, and its errors as
 * ability errors (unknown → 404, busy → 409)
 */
return function (string $name, callable $fn) {
	/** @var WebsiteSnapshots $snapshots */
	$snapshots = wire()->modules->get('WebsiteSnapshots');
	try {
		return $fn($snapshots, $snapshots->website($name));
	} catch (WebsiteRuleException $e) {
		throw new \Abilities\AbilityException($e->getMessage(), 'conflict', 409, $e->errors);
	} catch (Wire404Exception $e) {
		throw new \Abilities\AbilityException($e->getMessage(), 'not_found', 404);
	}
};
