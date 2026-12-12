<?php

namespace ProcessWire;

/**
 * Hook: login/user-edit-passkeys
 *
 * On a user's edit screen, superusers see the user's passkeys and can remove them (a lost
 * device). Adding a passkey is only for the user, in their Profile or the CMS app's Account.
 * Removing happens on save (login/user-edit-passkeys-save).
 */

return [
	'hook' => 'ProcessPageEdit::buildFormContent',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$page = $event->object->getPage();
		if (!$page instanceof User || !$wire->user->isSuperuser()) return;
		/** @var Login $login */
		$login = $wire->modules->get('Login');
		$items = $login->passkeys()->all($page);
		if (!count($items)) return;

		/** @var InputfieldCheckboxes $f */
		$f = $wire->modules->get('InputfieldCheckboxes');
		$f->attr('name', '_login_passkeys_remove');
		$f->label = __('Passkeys');
		$f->icon = 'key';
		$f->description = __('This user logs in with these passkeys. Check one to remove it when saving (a lost or old device).');
		foreach ($items as $item) {
			$used = $item['lastUsed'] ? sprintf(__('last used %s'), wireRelativeTimeStr($item['lastUsed'])) : __('never used');
			$f->addOption($item['id'], sprintf('%s (%s, %s)', $item['name'], sprintf(__('added %s'), wireDate('j M Y', $item['created'])), $used));
		}
		$f->collapsed = Inputfield::collapsedYes;
		/** @var InputfieldWrapper $form */
		$form = $event->return;
		$form->add($f);
	},
];
