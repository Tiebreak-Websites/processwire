<?php

namespace ProcessWire;

/**
 * Hook: website-revisions/delete-from-admin
 *
 * A Delete button in the Revisions tab (page-editor-tab.php, superusers) posts the page
 * editor's form with `_revision_delete` = the revision's ID: delete that revision instead of
 * saving the page, then show the editor again.
 */

return [
	'hook' => 'ProcessPageEdit::execute',
	'type' => 'before',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$input = $wire->input;
		$revisionId = $input->requestMethod('POST') ? (int) $input->post('_revision_delete') : 0;
		if ($revisionId < 1) return;

		$session = $wire->session;
		$session->CSRF->validate();
		/** @var WebsiteRevisions $revisions */
		$revisions = $wire->modules->get('WebsiteRevisions');
		$page = $wire->pages->get('id=' . (int) $input->get('id') . ', include=all');
		if (!$page->id || !$revisions->canDelete($page)) throw new WirePermissionException(__('Only superusers may delete revisions'));

		try {
			$revisions->delete($page, $revisionId);
			$session->message(__('The revision was deleted'));
		} catch (Wire404Exception $e) {
			$session->error(__('Unknown revision'));
		}
		$session->location($page->editUrl() . '#ProcessPageEditRevisions');
	},
];
