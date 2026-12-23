<?php

namespace ProcessWire;

/**
 * Inbox: only website users (and superusers) may view its pages, on their websites (Multisite's
 * access hooks). Without this they would have the home page's access, which guests may view.
 */
$rm = rockmigrations();
foreach (['inbox', 'inbox_submissions', 'inbox_submission', 'inbox_contacts'] as $template) {
	foreach ([Websites::roleAdmin, Websites::roleEditor] as $role) $rm->setTemplateAccess($template, $role, 'view');
}
