<?php

namespace ProcessWire;

/**
 * Field: contact_email
 *
 * Where a website's contact form is sent (POST /api/network/submit-contact-form/): one or more
 * email addresses, comma-separated. Translatable, so each language can go to its own team; blank
 * in a language uses the default language's (Websites::inheritBlankFields). Checked on save
 * (Websites::checkWebsite) and never output by the public website API.
 */
return [
	'type' => 'TextLanguage',
	'label' => 'Contact email',
	'description' => 'Where the contact form of the website is sent. Several addresses: separate them with commas.',
	'notes' => 'Blank in a language: the default language\'s address. Blank everywhere: no email is sent (the form is still saved in the website\'s inbox, when it has one).',
	'maxlength' => 1024,
	'langBlankInherit' => LanguagesPageFieldValue::langBlankInheritDefault,
];
