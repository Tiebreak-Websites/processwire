<?php namespace ProcessWire;
// site/modules/Multisite/api/_/network/submit-contact-form.form.php → POST /api/network/submit-contact-form/

/**
 * Send a website's contact form
 *
 * For every website of the network: saves the form in the website's inbox (Inbox module, when
 * it is installed and the website's inbox is published), then emails it to the website's contact
 * email (its `contact_email` in the request language, `?lang`), never to an address in the request.
 * A success when at least one of them worked; a website may have only one of them. Form
 * data (urlencoded or multipart), so browsers on any website can post it without a CORS
 * preflight, with fetch() or a plain HTML form. Reply-To is the visitor's address.
 *
 * Spam: `homepage` is a honeypot (keep it in the form, hidden and empty); when it is filled the
 * response is a success but nothing is saved or sent. At most 5 messages per visitor IP in 10 minutes (429).
 * 404 when the website doesn't exist, is unpublished or has neither an inbox nor a contact email.
 *
 * Fields of the form's own (budget, date…) are kept in the inbox, not in the email.
 */

$limit = 5; // messages per visitor IP…
$window = 600; // …in this many seconds
$maxOwnFields = 30; // the form's own fields kept in the inbox…
$maxOwnValue = 2000; // …and their length

$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'name'    => 'required|string|max:200',
	'email'   => 'required|email|max:254',
	'phone'   => 'sometimes|nullable|string|max:50',
	'company' => 'sometimes|nullable|string|max:200',
	'subject' => 'sometimes|nullable|string|max:200',
	'message' => 'required|string|max:10000',
	'page'    => 'sometimes|nullable|string|max:1024',
	'form'    => 'sometimes|nullable|string|max:100',
]);

// Applies ?lang (400 when the website doesn't use it), lets any origin read the response
$api = WebsiteApi::forRequest($data['website']);
$website = $api->website();
$recipients = $api->contactEmails();
// Optional: the core works without the Inbox module
$inbox = $modules->isInstalled('Inbox') ? $modules->get('Inbox') : null;
if ($inbox && !$inbox->isOn($website)) $inbox = null;
if (!$inbox && !count($recipients)) throw new ApiRouterException('This website has no contact form', 404);

// Honeypot filled: a bot. Answer as if sent, so it learns nothing.
if (trim((string) ($body['homepage'] ?? '')) !== '') return ['success' => true];

// Rate limit per visitor IP, for the whole network
$ipKey = 'contact-form.' . sha1($session->getIP() . '|' . $config->userAuthSalt);
$sent = (array) ($cache->get($ipKey) ?: []);
$sent = array_values(array_filter($sent, fn($time) => is_int($time) && $time > time() - $window));
if (count($sent) >= $limit) {
	header('Retry-After: ' . (min($sent) + $window - time()));
	throw new ApiRouterException('Too many messages, please try again later', 429);
}
$sent[] = time();
$cache->save($ipKey, $sent, $window);

// 1. The inbox, first: a failed email never loses a message
$saved = false;
if ($inbox) {
	$own = [];
	foreach (array_diff_key($body, $data, ['homepage' => 1]) as $key => $value) {
		if (count($own) >= $maxOwnFields) break;
		// Checkboxes and multiple selects: a list of texts
		$values = array_slice(array_filter((array) $value, 'is_scalar'), 0, $maxOwnFields);
		$text = mb_substr(implode(', ', $values), 0, $maxOwnValue);
		if ($text !== '') $own[$key] = $text;
	}
	try {
		$saved = (bool) $inbox->submit($website, array_diff_key($data, ['website' => 1]) + ['data' => array_diff_key($data, ['website' => 1]) + $own]);
	} catch (\Throwable $e) {
		$log->error("Contact form of $website->name, inbox: " . $e->getMessage());
	}
}

// 2. The email
// One line per field; header injection is impossible: values only go into the body,
// Reply-To is a validated address and the subject loses line breaks
$clean = fn($value) => trim(str_replace(["\r\n", "\r"], "\n", (string) $value));
$oneLine = fn($value) => trim(preg_replace('/\s+/', ' ', (string) $value));
$title = $oneLine($website->title);
$subject = $oneLine($data['subject'] ?? '');
$language = $user->language && $user->language->id ? $user->language->name : 'default';

$lines = [
	'Name: ' . $oneLine($data['name']),
	'Email: ' . $data['email'],
];
if ($oneLine($data['phone'] ?? '') !== '') $lines[] = 'Phone: ' . $oneLine($data['phone']);
if ($oneLine($data['company'] ?? '') !== '') $lines[] = 'Company: ' . $oneLine($data['company']);
if ($subject !== '') $lines[] = 'Subject: ' . $subject;
$text = implode("\n", $lines) . "\n\n" . $clean($data['message']) . "\n\n--\n"
	. "Website: $title ($website->name), language: $language\n"
	. ($oneLine($data['page'] ?? '') !== '' ? 'Sent from: ' . $oneLine($data['page']) . "\n" : '');

$delivered = false;
if (count($recipients)) {
	try {
		$mail = wireMail();
		$mail->to($recipients)
			->replyTo($data['email'], $oneLine($data['name']))
			->subject(mb_substr("Contact form, $title" . ($subject !== '' ? ": $subject" : ''), 0, 250))
			->body($text);
		$delivered = (bool) $mail->send();
	} catch (\Throwable $e) {
		$log->error("Contact form of $website->name: " . $e->getMessage());
	}
}

if (!$saved && !$delivered) {
	// Nowhere else: keep the message, so it can be passed on by hand
	$log->save('contact-form', "NOT SENT website=$website->name lang=$language to=" . implode(',', $recipients) . ' ' . json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
	throw new ApiRouterException('The message could not be sent, please try again later', 503);
}

// Without the visitor's data: an erased person must not stay in a log
$email = !count($recipients) ? 'none' : (($delivered ? 'sent' : 'NOT SENT') . ' to=' . implode(',', $recipients));
$log->save('contact-form', "website=$website->name lang=$language inbox=" . ($saved ? 'saved' : ($inbox ? 'FAILED' : 'none')) . " email=$email");
return ['success' => true];
