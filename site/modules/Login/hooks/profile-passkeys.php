<?php

namespace ProcessWire;

/**
 * Hook: login/profile-passkeys
 *
 * A "Passkeys" section after the admin Profile form: the user's passkeys (name, added, last
 * used) with Rename and Remove, and "Add a passkey". The same as the CMS app's Account screen;
 * both use /api/login/passkeys/… (Login.admin.js).
 */

return [
	'hook' => 'ProcessProfile::execute',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$user = $wire->user;
		if (!$user->isLoggedin() || $wire->input->requestMethod('POST')) return;
		/** @var Login $login */
		$login = $wire->modules->get('Login');
		if (!$login->get('passkeys')) return;

		$passkeys = $login->passkeys();
		$e = fn(string $s) => $wire->sanitizer->entities($s);
		$modules = $wire->modules;
		$items = $passkeys->all($user);

		if (count($items)) {
			/** @var MarkupAdminDataTable $table */
			$table = $modules->get('MarkupAdminDataTable');
			$table->setEncodeEntities(false);
			$table->setSortable(false);
			$table->headerRow([__('Name'), __('Added'), __('Last used'), '']);
			foreach ($items as $item) {
				$name = $e($item['name']) . ($item['provider'] && $item['provider'] !== $item['name'] ? ' <span class="detail">' . $e($item['provider']) . '</span>' : '');
				$actions = "<button type='button' class='ui-button ui-priority-secondary LoginPasskeyRename' data-id='$item[id]' data-name='" . $e($item['name']) . "'>" . $e(__('Rename')) . '</button> ' .
					"<button type='button' class='ui-button ui-priority-secondary LoginPasskeyRemove' data-id='$item[id]' data-name='" . $e($item['name']) . "'>" . $e(__('Remove')) . '</button>';
				$table->row([
					$name,
					$e(wireDate('j M Y', $item['created'])),
					$item['lastUsed'] ? $e(wireRelativeTimeStr($item['lastUsed'])) : '<span class="detail">' . $e(__('Never')) . '</span>',
					$actions,
				]);
			}
			$list = $table->render();
		} else {
			$list = '<p class="description">' . $e(__('No passkeys yet. Add one to log in with your fingerprint, face or device PIN instead of your password.')) . '</p>';
		}

		/** @var InputfieldButton $button */
		$button = $modules->get('InputfieldButton');
		$button->attr('id', 'LoginPasskeyAdd');
		$button->attr('type', 'button');
		$button->val(__('Add a passkey'));
		$button->icon = 'plus';

		/** @var InputfieldMarkup $f */
		$f = $modules->get('InputfieldMarkup');
		$f->label = __('Passkeys');
		$f->icon = 'key';
		$f->description = __('Log in with your fingerprint, face or device PIN instead of a password and 2FA code. A passkey works on the ProcessWire admin and the CMS app.');
		$ids = array_map(fn($item) => $item['credentialId'], $items);
		$f->value = "<div id='LoginPasskeys' data-api='" . $e($wire->config->urls->root . 'api/login/') . "'" .
			" data-csrf='" . $e((string) $wire->session->CSRF()->getTokenValue()) . "'" .
			" data-rp-id='" . $e($passkeys->rpId()) . "' data-user-id='" . $e($passkeys->userId($user)) . "'" .
			" data-credential-ids='" . $e(json_encode($ids)) . "'" .
			" data-confirm-remove='" . $e(__('Remove the passkey "%s"? It can no longer log in.')) . "'" .
			" data-rename='" . $e(__('Name of the passkey')) . "'" .
			" data-unsupported='" . $e(__('This browser can\'t add passkeys.')) . "'>" .
			$list . "<p class='LoginPasskeyAddRow' hidden>" . $button->render() . "</p><p class='LoginPasskeyError ui-state-error-text' role='alert'></p></div>";

		/** @var InputfieldWrapper $wrapper */
		$wrapper = $wire->wire(new InputfieldWrapper());
		$wrapper->add($f);
		$event->return .= $wrapper->render();
		$wire->config->scripts->add($wire->config->urls('Login') . 'Login.admin.js?v=100');
	},
];
