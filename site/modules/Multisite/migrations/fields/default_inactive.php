<?php

namespace ProcessWire;

/**
 * Field: default_inactive
 *
 * The default language's "Active" status, which ProcessWire doesn't have: checked, the page is
 * not on the website in the install's default language, as an unchecked "Active" box
 * (LanguageSupportPageNames status{id}) does for the other languages. Published still applies.
 * WebsiteApi (isActiveInLanguage, publicChildren) and Page::viewable($defaultLanguage)
 * (site/modules/Multisite/hooks/websites/default-inactive-viewable.php) read it. On every content template: page and
 * collection item templates get it from afterData.php and when they are added
 * (site/modules/Multisite/hooks/websites/default-inactive-field.php).
 * The CMS app shows it as the default language in "Active languages", not in the form.
 */
return [
	'type' => 'checkbox',
	'label' => 'Inactive in the default language',
	'description' => 'Checked: the website doesn\'t show this page in the default language. The other languages are turned on and off with their own "Active" checkbox (Settings tab).',
	'collapsed' => Inputfield::collapsedBlank,
	'flags' => Field::flagSystem,
	'tags' => 'system',
];
