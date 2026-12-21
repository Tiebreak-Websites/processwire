<?php

namespace ProcessWire;

/**
 * Hook: mcp/user-connectors-tab
 *
 * An "AI & MCP" tab in the user editor (Access → Users), for admins (user-admin): whether this
 * user may connect an AI app and how, in plain words: the MCP server's address, the websites the
 * AI reaches, steps for Claude, ChatGPT, Claude Code and Cursor, accounts for AI agents, and the apps
 * already connected (Oauth module), which an admin can disconnect here
 * (mcp/user-connectors-disconnect). The CMS app's Account → AI apps tab shows the same guide to
 * the user.
 */

return [
	'hook' => 'ProcessPageEdit::buildForm',
	'handler' => function (HookEvent $event) {
		/** @var ProcessPageEdit $process */
		$process = $event->object;
		$user = $process->getPage();
		$wire = $event->wire();
		if (!$user instanceof User || !$user->id || $user->isGuest() || !$wire->user->hasPermission('user-admin')) return;

		$modules = $wire->modules;
		/** @var Mcp $mcp */
		$mcp = $modules->get('Mcp');
		$info = $mcp->connectInfo($user);
		$e = fn(string $s) => $wire->sanitizer->entities($s);
		// __() returns entity-encoded text: "**word**" in a translation becomes bold after encoding
		$bold = fn(string $html) => preg_replace('/\*\*(.+?)\*\*/', '<b>$1</b>', $html);
		$code = fn(string $s) => '<code style="user-select:all">' . $e($s) . '</code>';

		/** @var InputfieldWrapper $tab */
		$tab = $wire->wire(new InputfieldWrapper());
		$tab->attr('id', 'ProcessPageEditMcp');
		$tab->attr('title', __('AI & MCP'));
		$tab->addClass('WireTab');

		$add = function (string $label, string $icon, string $html, bool $collapsed = false) use ($modules, $tab, $bold) {
			/** @var InputfieldMarkup $f */
			$f = $modules->get('InputfieldMarkup');
			$f->label = $label;
			$f->icon = $icon;
			$f->value = $bold($html);
			if ($collapsed) $f->collapsed = Inputfield::collapsedYes;
			$tab->add($f);
			return $f;
		};

		// What MCP is, and who may use it
		$add(__('AI apps and agents (MCP)'), 'plug', '<p>'
			. __('AI apps such as **Claude**, **ChatGPT**, **Claude Code** or **Cursor** can work on the websites through this site\'s **MCP server**: list pages, read and change content, blocks, documents, globals and data tables, much like an editor in the CMS.') . '</p><p>'
			. __('The AI always acts as **one user**: it reaches only the websites in that user\'s **Websites** field and does only what their website role (website-admin, website-editor) allows. New pages it creates are **hidden**: published, but only front ends in development show them, until it is told to make them public. Every call is written to **Setup → Logs → mcp**.') . '</p><p>'
			. sprintf(__('Users need the role %s, whether a person uses an AI agent or the user **is** an AI agent. For an agent that isn\'t a person (a translation agent, an assistant for a client), make a separate user with %s, a website role and only the websites it may touch: its changes then show under its own name.'), $code(Mcp::role), $code(Mcp::role)) . '</p>');

		if (!$info['allowed']) {
			$add(__('This user can\'t connect AI apps'), 'ban', '<p>'
				. sprintf(__('Give this user the role %s (and keep their website role and Websites).'), $code(Mcp::role)) . '</p>');
		} else {
			// 1. Address and reach
			$websites = $info['websites']
				? '<ul>' . implode('', array_map(fn($w) => '<li>' . $e($w['title']) . ' <span class="detail">(' . $e($w['name']) . ', ' . $e($w['role']) . ')</span></li>', $info['websites'])) . '</ul>'
				: '<p>' . __('**No websites yet**: set the Websites field and a website role, or the AI can\'t reach any content.') . '</p>';
			$add(__('1. The address of the MCP server'), 'link', '<p><input type="text" readonly value="' . $e($info['url']) . '" onclick="this.select()" style="width:100%;font-family:monospace" aria-label="' . $e(__('MCP server address')) . '"></p>'
				. '<p>' . __('The AI works as this user, on these websites:') . '</p>' . $websites);

			// 2. Steps per app
			$who = __('A window of this site opens: log in to the CMS **as this user** and click **Allow**.') . '</p><p>'
				. __('Connecting an AI agent\'s account for someone else? Use a private window, or log out of your own account there first: the app acts as whoever is logged in.');
			if ($info['oauth']) {
				$steps = '<p><b>Claude</b> (claude.ai, the desktop and mobile apps)</p><ol>'
					. '<li>' . __('**Settings** → **Connectors** → **Add custom connector**.') . '</li>'
					. '<li>' . __('Give it a name (the site\'s name), paste the address, click **Add**, then **Connect**.') . '</li></ol>'
					. '<p><b>ChatGPT</b> (paid plans)</p><ol>'
					. '<li>' . __('**Settings** → **Apps & Connectors** → **Advanced settings**: turn on **Developer mode**.') . '</li>'
					. '<li>' . __('Click **Create**, give it a name, paste the address, choose **OAuth** and confirm.') . '</li></ol>'
					. '<p><b>Claude Code</b></p><pre style="white-space:pre-wrap">' . $e('claude mcp add --transport http ' . preg_replace('/[^a-z0-9]+/', '-', strtolower($info['title'])) . ' ' . $info['url']) . '</pre><p>' . __('Then run **/mcp** in Claude Code and choose **Authenticate**.') . '</p>'
					. '<p><b>Cursor, VS Code and other MCP clients</b></p><pre style="white-space:pre-wrap">' . $e(json_encode(['mcpServers' => ['cms' => ['url' => $info['url']]]], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)) . '</pre>'
					. '<p class="notes">' . __('Clients that support OAuth open the sign-in window on their own.') . '</p>';
				$add(__('2. Add it to the AI app'), 'plus', $steps);
				$add(__('3. Allow it'), 'check', '<p>' . $who . '</p><p>' . __('Done: the app now works as this user. Connections last 30 days after the last use and can be disconnected below at any time.') . '</p>');
			} else {
				$add(__('2. Give the address and an API key'), 'key', '<p>' . __('This site connects AI apps with an **API key** (the OAuth module, for sign-in windows, is not installed):') . '</p><ol>'
					. '<li>' . __('On the Content tab, under **API keys**, name a **New key** (for example after the app) and save. Copy the key shown after saving: it is shown once. The user can also make keys in the CMS, under Account → API keys.') . '</li>'
					. '<li>' . __('In the AI app, add the address with the header **Authorization: Bearer** followed by the key. Claude.ai and ChatGPT need OAuth; Claude Code, Cursor and most other clients accept the header.') . '</li></ol>');
			}

			// API key route (clients without OAuth, scripts)
			$add(__('Without a sign-in window: an API key'), 'key', '<p>'
				. ($info['apiKey'] ? __('This user **has API keys**.') : __('This user has no API key.'))
				. ' ' . __('An API key works where OAuth isn\'t possible (scripts, agents running on a server). Make one per app on the Content tab under **API keys** (the user can also make them in the CMS, under Account → API keys); send it as the header **Authorization: Bearer** followed by the key.') . '</p>'
				. '<pre style="white-space:pre-wrap">' . $e('claude mcp add --transport http cms ' . $info['url'] . ' --header "Authorization: Bearer YOUR_API_KEY"') . '</pre>', true);

			// Connected apps (Oauth)
			if ($info['oauth']) {
				/** @var Oauth $oauth */
				$oauth = $modules->get('Oauth');
				$items = $oauth->connections(false, $user);
				if ($items) {
					/** @var InputfieldCheckboxes $f */
					$f = $modules->get('InputfieldCheckboxes');
					$f->attr('name', '_mcp_disconnect');
					$f->label = __('Connected apps');
					$f->icon = 'plug';
					$f->description = __('Apps this user allowed. Check one to disconnect it when saving: it stops working at once.');
					foreach ($items as $c) {
						$used = $c['lastUsed'] ? sprintf(__('last used %s'), wireRelativeTimeStr($c['lastUsed'])) : __('not used yet');
						$f->addOption($c['id'], sprintf('%s (%s, %s)', $c['app'], sprintf(__('connected %s'), wireDate('j M Y', $c['connected'])), $used));
					}
					$tab->add($f);
				} else {
					$add(__('Connected apps'), 'plug', '<p>' . __('No apps connected yet.') . '</p>');
				}
			}
		}

		/** @var InputfieldForm $form */
		$form = $event->return;
		$after = $form->find('id=' . $process->className() . 'Content')->first();
		if ($after && $after->id) $form->insertAfter($tab, $after);
		else $form->prepend($tab);
	},
];
