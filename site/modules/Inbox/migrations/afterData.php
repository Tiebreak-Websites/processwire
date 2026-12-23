<?php

namespace ProcessWire;

/**
 * Inbox: contacts have activities, and only website users (and superusers) may view its pages, on their websites (Multisite's
 * access hooks). Without this they would have the home page's access, which guests may view.
 */
$rm = rockmigrations();

// Notes and activities of contacts (PageActivity). Here, not in the shared template's file: that one
// is migrated before PageActivity is installed
$rm->setTemplateData('contact', ['noChildren' => 0, 'childTemplates' => ['page_activity']]);

foreach (['inbox', 'inbox_submissions', 'inbox_submission', 'inbox_contacts'] as $template) {
	foreach ([Websites::roleAdmin, Websites::roleEditor] as $role) $rm->setTemplateAccess($template, $role, 'view');
}
