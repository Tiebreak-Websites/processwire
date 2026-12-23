<?php namespace ProcessWire;

/**
 * Sample submissions and contacts in a website's inbox, to look at and test its screens
 *
 *   ddev exec php site/modules/Inbox/scripts/sample-data.php [website]            add them (default: example)
 *   ddev exec php site/modules/Inbox/scripts/sample-data.php [website] --remove   delete them for good
 *
 * Development only. Made with Inbox::submit(), as real forms, then dated back over a month.
 * Everything is invented: addresses end in .example, which no one can receive email at. No
 * notifications are sent. Each has `sample` in its sent data, which is what --remove looks for.
 */
if(PHP_SAPI !== 'cli') exit(1);
chdir(dirname(__DIR__, 4));
include './index.php';

$wire = wire();
$fail = function(string $message): never { fwrite(STDERR, "$message\n"); exit(1); };
if(!$wire->config->debug) $fail('Only for development: turn on debug mode');
$arguments = array_values(array_diff(array_slice($argv, 1), ['--remove']));
$name = $wire->sanitizer->pageName($arguments[0] ?? 'example');
$pages = $wire->pages;
$website = $pages->get("parent=1, template=website, name=$name, include=all");
/** @var Inbox|null $inbox */
$inbox = $wire->modules->isInstalled('Inbox') ? $wire->modules->get('Inbox') : null;
if(!$inbox) $fail('Inbox isn\'t installed: run the migration first');
if(!$website instanceof WebsitePage || !$inbox->isOn($website)) $fail("No website \"$name\" with an inbox");
$admin = $wire->users->get($wire->config->superUserPageID);
$wire->users->setCurrentUser($admin);

$samples = function() use($pages, $inbox, $website): array {
	$found = [];
	foreach($pages->find('parent_id=' . $inbox->section($website, Inbox::submissionsName)->id . ', template=' . Inbox::templateSubmission . ', include=all') as $page) {
		$json = json_decode((string) $page->getUnformatted('json_data'), true);
		if(!empty($json['data']['sample'])) $found[] = $page;
	}
	return $found;
};

if(in_array('--remove', $argv, true)) {
	$contacts = [];
	$deleted = 0;
	foreach($samples() as $submission) {
		$contact = $submission->getUnformatted('contact');
		if($contact instanceof Page && $contact->id && str_ends_with((string) $contact->email, '.example')) $contacts[$contact->id] = $contact;
		$pages->delete($submission, true);
		$deleted++;
	}
	$people = 0;
	foreach($contacts as $contact) {
		if($pages->count("contact=$contact->id, include=all")) continue;
		$pages->delete($contact);
		$people++;
	}
	echo "Deleted $deleted sample submission(s) and $people contact(s) from $name\n";
	exit;
}
if(count($samples())) $fail("$name has sample data already: delete it with --remove first");

// Nobody is emailed about samples
$wire->addHookBefore('WireMail::send', function(HookEvent $event) {
	$event->replace = true;
	$event->return = 1;
});

// name, email, phone, company
$people = [
	'ana' => ['Ana Kovač', 'ana.kovac@nordwind.example', '+44 20 7946 0101', 'Nordwind Travel'],
	'james' => ['James Whitfield', 'james@whitfield-partners.example', '+44 20 7946 0123', 'Whitfield & Partners'],
	'lucia' => ['Lucía Fernández', 'lucia@casaverde.example', '', 'Casa Verde'],
	'peter' => ['Peter Lang', 'p.lang@lang-metall.example', '+1 202 555 0143', 'Lang Metallbau GmbH'],
	'mei' => ['Mei Tanaka', 'mei.tanaka@koharu.example', '', ''],
	'omar' => ['Omar Haddad', 'omar@haddad-logistics.example', '+1 202 555 0178', 'Haddad Logistics'],
	'sofia' => ['Sofia Rossi', 'sofia.rossi@studiorossi.example', '+44 20 7946 0155', 'Studio Rossi'],
	'nina' => ['Nina Berg', 'nina@berg-family.example', '', ''],
	'tom' => ['Tom', '', '+1 202 555 0119', ''],
	'grace' => ['Grace Okafor', 'grace@brightpath.example', '+44 20 7946 0177', 'Brightpath School'],
	'erik' => ['Erik Lindqvist', 'erik@fjallmedia.example', '', 'Fjäll Media'],
	'anon' => ['', '', '', ''],
	'seo' => ['Rank Booster', 'offers@rank-booster.example', '', ''],
	'crypto' => ['Crypto Profit', 'win@fast-coins.example', '+1 202 555 0100', 'Fast Coins'],
];
// person, form, message, extra data, days ago, status, [notes]
$submissions = [
	['ana', 'quote', "Hello,\n\nWe run a small travel agency and need a new website with online booking, in English, German and Croatian. Could you send us a quote?\n\nWe would like to launch before the summer.\n\nBest regards,\nAna", ['budget' => '10,000–20,000 EUR', 'services' => ['Design', 'Development', 'Translation'], 'start_date' => 'February'], 6, 'new', ['Called, no answer. Try again tomorrow morning.']],
	['james', 'contact', 'We are comparing three agencies for a rebrand and a new corporate website. Are you free for a call this week?', [], 4.2, 'new', []],
	['peter', 'quote', 'Please send an offer for a product catalogue with about 400 items and a data sheet for each one.', ['budget' => 'Over 20,000 EUR', 'services' => ['Development']], 2.6, 'new', []],
	['lucia', 'contact', 'Your contact page says you are open on Saturdays, but nobody was there last week. What are your opening hours?', [], 2.1, 'new', []],
	['tom', 'callback', 'Call me after 5', ['best_time' => 'After 5 pm'], 1.7, 'new', []],
	['mei', 'contact', 'Do you also offer maintenance for websites that were built by someone else?', [], 1.3, 'new', []],
	['grace', 'quote', 'Our school needs an accessible website that teachers can edit on their own. Do you have a discount for schools?', ['budget' => '5,000–10,000 EUR', 'services' => ['Design', 'Training']], 0.9, 'new', []],
	['anon', 'feedback', 'The menu does not open on my phone.', ['rating' => 2, 'may_contact' => false], 0.6, 'new', []],
	['nina', 'newsletter', '', ['agree' => true], 0.4, 'new', []],
	['ana', 'contact', 'Following up on my request from last week: did you have time to look at it? We can also meet in person.', [], 0.2, 'new', []],
	['omar', 'contact', 'Can you connect our website to our shipment tracking system? It has a REST API.', [], 0.05, 'new', []],
	['sofia', 'quote', 'We loved your work for the design museum and would like something similar for our studio.', ['budget' => '10,000–20,000 EUR', 'services' => ['Design']], 27, 'read', ['Sent the portfolio and a first estimate.', 'They signed. Kick-off is planned for January.']],
	['erik', 'contact', 'Which photographer took the pictures on your home page? We would like to hire them.', [], 25, 'read', ['Replied with the contact details.']],
	['james', 'newsletter', '', ['agree' => true], 23, 'read', []],
	['nina', 'contact', 'Thank you for the quick help yesterday!', [], 21, 'read', []],
	['peter', 'callback', 'Please call back about the invoice.', ['best_time' => 'Morning'], 18, 'read', ['Passed on to accounting.']],
	['lucia', 'feedback', 'Great website, very easy to use. Only the search could be faster.', ['rating' => 4, 'may_contact' => true], 16, 'read', []],
	['tom', 'callback', '', ['best_time' => 'Any time'], 14, 'read', []],
	['omar', 'quote', 'We need a landing page for a trade fair in three weeks. Is that possible?', ['budget' => 'Under 5,000 EUR', 'services' => ['Design', 'Development']], 12, 'read', ['Too short notice, recommended a partner.']],
	['mei', 'contact', 'Is there a Japanese version of your brochure?', [], 11, 'read', []],
	['grace', 'contact', 'Could one of your designers visit our class and talk about the job?', [], 9, 'read', []],
	['erik', 'newsletter', '', ['agree' => true], 8, 'read', []],
	['seo', 'contact', 'We put your website on page 1 of Google in 7 days, guaranteed!!! Reply now for a discount.', [], 20, 'spam', []],
	['crypto', 'quote', 'Earn 500 per day from home. Limited places, sign up today and get your bonus.', [], 13, 'spam', []],
	['seo', 'contact', 'Did you see our last offer? 1000 backlinks for only 99.', [], 7, 'spam', []],
	['seo', 'feedback', 'Nice site! Buy backlinks here.', ['rating' => 5], 3, 'spam', []],
];
// More new ones, so the list has a second page
$questions = [
	'What does a small website with five pages cost?', 'Do you work with clients outside the country?', 'How long does a website usually take?',
	'Can we keep our domain when we move to you?', 'Do you offer hosting and email addresses too?', 'Is it possible to visit your office next week?',
];
$firstNames = ['Laura', 'Daniel', 'Ivana', 'Marcus', 'Elif', 'Hugo', 'Petra', 'Samuel', 'Clara', 'Jonas', 'Aisha', 'Victor', 'Helena', 'Noah', 'Maja', 'Felix', 'Irene', 'Oscar'];
foreach($firstNames as $i => $first) {
	$people["more$i"] = [$first . ' ' . ['Miller', 'Novak', 'Silva'][$i % 3], strtolower($first) . '@' . ['harbour', 'oakfield', 'lumen'][$i % 3] . '.example', $i % 4 ? '' : sprintf('+1 202 555 01%02d', 20 + $i), $i % 3 ? '' : 'Harbour Hotels'];
	$submissions[] = ["more$i", 'contact', $questions[$i % count($questions)], [], 7.5 + $i * 0.7, 'new', []];
}
usort($submissions, fn(array $a, array $b) => $b[4] <=> $a[4]);

// Notes about the person, on their contact
$contactNotes = [
	'ana' => ['Prefers email over phone.', 'Decides together with her business partner, copy both on offers.'],
	'james' => ['Met at the trade fair in October.'],
	'sofia' => ['Client since December. Invoices go to her accountant.'],
];

$sources = [
	['https://www.example.com/contact/', 'https://www.google.com/'],
	['https://www.example.com/pricing/?utm_source=newsletter&utm_medium=email&utm_campaign=winter', ''],
	['https://www.example.com/', 'https://www.linkedin.com/'],
];
/** @var PageActivity $activity */
$activity = $wire->modules->get('PageActivity');
$update = $wire->database->prepare('UPDATE pages SET created=FROM_UNIXTIME(:time), modified=FROM_UNIXTIME(:time2) WHERE id=:id');
$date = fn(int $id, int $time) => $update->execute([':time' => $time, ':time2' => $time, ':id' => $id]);
$contactDates = [];
foreach($submissions as $i => [$who, $form, $message, $extra, $daysAgo, $status, $notes]) {
	[$person, $email, $phone, $company] = $people[$who];
	$time = time() - (int) round($daysAgo * 86400);
	$wire->users->setCurrentUser($wire->users->getGuestUser()); // as a visitor
	$submission = $inbox->submit($website, [
		'form' => $form, 'name' => $person, 'email' => $email, 'phone' => $phone, 'company' => $company, 'message' => $message,
		'page' => $sources[$i % 3][0], 'referrer' => $sources[$i % 3][1],
		'data' => array_filter(['name' => $person, 'email' => $email, 'phone' => $phone, 'company' => $company, 'message' => $message], 'strlen') + $extra + ['sample' => true],
	]);
	$wire->users->setCurrentUser($admin);
	$date($submission->id, $time);
	$contact = $submission->getUnformatted('contact');
	if($contact instanceof Page && $contact->id && !isset($contactDates[$contact->id])) {
		$date($contact->id, $contactDates[$contact->id] = $time);
		foreach($contactNotes[$who] ?? [] as $note) $activity->add($contact, $note);
		foreach(array_reverse($activity->all($contact)) as $n => $entry) $date($entry['id'], min(time(), $time + $n * 5 * 3600));
	}
	foreach($notes as $note) $activity->add($submission, $note);
	if($status !== 'new') {
		$submission->of(false);
		$submission->set('submission_status', $status);
		$submission->save();
		$date($submission->id, $time);
	}
	// Received at once, the rest a few hours apart, never in the future
	foreach(array_reverse($activity->all($submission)) as $n => $entry) $date($entry['id'], min(time(), $time + $n * 3 * 3600));
}
$pages->uncacheAll();
echo 'Added ' . count($submissions) . ' sample submissions and ' . count($contactDates) . " contacts to $name\n";
