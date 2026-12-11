<?php

namespace ProcessWire;

/**
 * Hook: website-revisions/restore-from-admin
 *
 * The Restore button of the comparison screen (compare-in-admin.php) posts to the page
 * editor with `_revision_restore` = the revision's ID: restore that revision, then show the
 * editor again with what happened.
 */

return [
	'hook' => 'ProcessPageEdit::execute',
	'type' => 'before',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$input = $wire->input;
		$revisionId = $input->requestMethod('POST') ? (int) $input->post('_revision_restore') : 0;
		if ($revisionId < 1) return;

		$session = $wire->session;
		$session->CSRF->validate();
		/** @var WebsiteRevisions $revisions */
		$revisions = $wire->modules->get('WebsiteRevisions');
		$page = $wire->pages->get('id=' . (int) $input->get('id') . ', include=all');
		if (!$page->id || !$revisions->canEdit($page)) throw new WirePermissionException(__('You may not edit this page'));

		try {
			$report = $revisions->restore($page, $revisionId);
			$session->message($report['current'] ? __('The revision was restored') : __('The page already has the content of this revision'));
			foreach ($report['warnings'] as $warning) $session->warning($warning);
		} catch (JsonApiException $e) {
			$session->error(__('The revision could not be restored') . ': ' . $e->getMessage()
				. ($e->errors ? ' (' . implode('; ', array_map(fn($k, $v) => "$k: $v", array_keys($e->errors), $e->errors)) . ')' : ''));
		} catch (Wire404Exception $e) {
			$session->error(__('Unknown revision'));
		}
		$session->location($page->editUrl());
	},
];
