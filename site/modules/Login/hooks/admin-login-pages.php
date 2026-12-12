<?php

namespace ProcessWire;

/**
 * Hook: login/admin-login-pages
 *
 * Login link pages of the admin login (guests only):
 * - ?login_link=1: "Email me a login link", a form for the email address. The answer is the
 *   same whether the address has an account or not.
 * - ?login_link={token}: the link from the email. A "Log in" button (POST with CSRF), so mail
 *   scanners that open links don't use it up; then the 2FA code step when the user has 2FA.
 */

return [
	'hook' => 'ProcessLogin::execute',
	'type' => 'before',
	'handler' => function (HookEvent $event) {
		$wire = $event->wire();
		$input = $wire->input;
		$value = $input->get('login_link');
		if (!is_string($value) || $value === '' || $wire->user->isLoggedin() || $wire->page->template->name !== 'admin') return;

		/** @var Login $login */
		$login = $wire->modules->get('Login');
		if (!$login->get('links')) return;

		/** @var ProcessLogin $process */
		$process = $event->object;
		$modules = $wire->modules;
		$e = fn(string $s) => $wire->sanitizer->entities($s);
		$loginUrl = $wire->config->urls->admin . 'login/';
		$back = "<p class='pw-login-links'><a href='" . $e($loginUrl) . "'>" . wireIconMarkup('angle-left') . ' ' . $e(__('Back to login')) . '</a></p>';
		$event->replace = true;

		// The link from the email
		if ($value !== '1') {
			$link = $login->links()->peek($value);
			if (!$link || $link['app'] !== 'admin') {
				$process->headline(__('Login link'));
				$process->error(__('This login link has expired or was used already.'));
				$event->return = "<p><a class='ui-button' href='" . $e($loginUrl . '?login_link=1') . "'>" . $e(__('Email me a new link')) . '</a></p>' . $back;
				return;
			}

			/** @var InputfieldForm $form */
			$form = $modules->get('InputfieldForm');
			$form->attr('id', 'ProcessLoginForm');
			$form->attr('action', $loginUrl . '?login_link=' . rawurlencode($value));
			/** @var InputfieldSubmit $f */
			$f = $modules->get('InputfieldSubmit');
			$f->attr('name', 'login_link_submit');
			$f->val(__('Log in'));
			$form->add($f);

			if ($input->post('login_link_submit')) {
				try {
					$form->processInput($input->post);
					$used = $login->links()->redeem($value, 'admin');
					$login->finishAdmin($used['user'], 'link'); // redirects
				} catch (LoginException|WireCSRFException $ex) {
					$process->error($ex->getMessage());
					$wire->session->location($loginUrl . '?login_link=1');
				}
			}

			$process->headline(__('Log in'));
			$event->return = '<p>' . sprintf($e(__('Log in to %s as %s.')), $e($login->passkeys()->rpName()), '<strong>' . $e((string) ($link['user']->email ?: $link['user']->name)) . '</strong>') . '</p>' . $form->render() . $back;
			return;
		}

		// Ask for a link
		/** @var InputfieldForm $form */
		$form = $modules->get('InputfieldForm');
		$form->attr('id', 'ProcessLoginForm');
		$form->attr('action', $loginUrl . '?login_link=1');
		/** @var InputfieldEmail $f */
		$f = $modules->get('InputfieldEmail');
		$f->attr('id+name', 'login_link_email');
		$f->attr('autocomplete', 'email');
		$f->attr('required', 'required');
		$f->addClass('InputfieldFocusFirst');
		$f->label = __('Email');
		$f->description = __('We\'ll email you a link that logs you in.');
		$f->collapsed = Inputfield::collapsedNever;
		$form->add($f);
		/** @var InputfieldSubmit $f */
		$f = $modules->get('InputfieldSubmit');
		$f->attr('name', 'login_link_send');
		$f->val(__('Email me a login link'));
		$form->add($f);

		$process->headline(__('Email me a login link'));
		if ($input->post('login_link_send')) {
			try {
				$form->processInput($input->post);
				$email = (string) $form->getChildByName('login_link_email')->val();
				if ($email !== '') {
					$login->links()->send($email, 'admin');
					$process->message(sprintf(__('If %s belongs to an account, we sent it a login link. Check your email.'), $email));
					$wire->session->location($loginUrl);
				}
			} catch (LoginException|WireCSRFException $ex) {
				$process->error($ex->getMessage());
			}
		}
		$event->return = $form->render() . $back;
	},
];
