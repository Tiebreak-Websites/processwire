<?php namespace ProcessWire;
// site/modules/Multisite/api/_/network/submit-contact-form.form.php → POST /api/network/submit-contact-form/

/**
 * Send a website's contact form
 *
 * For every website of the network: emails the form to the website's contact email (its
 * `contact_email` in the request language, `?lang`), never to an address in the request. Form
 * data (urlencoded or multipart), so browsers on any website can post it without a CORS
 * preflight, with fetch() or a plain HTML form. Reply-To is the visitor's address.
 *
 * Spam: `homepage` is a honeypot (keep it in the form, hidden and empty); when it is filled the
 * response is a success but nothing is sent. At most 5 messages per visitor IP in 10 minutes (429).
 * 404 when the website doesn't exist, is unpublished or has no contact email.
 */

$limit = 5; // messages per visitor IP…
$window = 600; // …in this many seconds

$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'name'    => 'required|string|max:200',
	'email'   => 'required|email|max:254',
	'phone'   => 'sometimes|nullable|string|max:50',
	'subject' => 'sometimes|nullable|string|max:200',
	'message' => 'required|string|max:10000',
	'page'    => 'sometimes|nullable|string|max:1024',
]);

// Applies ?lang (400 when the website doesn't use it), lets any origin read the response
$api = WebsiteApi::forRequest($data['website']);
$website = $api->website();
$recipients = $api->contactEmails();
if (!count($recipients)) throw new ApiRouterException('This website has no contact form', 404);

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
if ($subject !== '') $lines[] = 'Subject: ' . $subject;
$text = implode("\n", $lines) . "\n\n" . $clean($data['message']) . "\n\n--\n"
	. "Website: $title ($website->name), language: $language\n"
	. ($oneLine($data['page'] ?? '') !== '' ? 'Sent from: ' . $oneLine($data['page']) . "\n" : '');

$mail = wireMail();
$mail->to($recipients)
	->replyTo($data['email'], $oneLine($data['name']))
	->subject(mb_substr("Contact form, $title" . ($subject !== '' ? ": $subject" : ''), 0, 250))
	->body($text);

$delivered = false;
try {
	$delivered = (bool) $mail->send();
} catch (\Throwable $e) {
	$log->error("Contact form of $website->name: " . $e->getMessage());
}

if (!$delivered) {
	// Keep the message, so it can be passed on by hand
	$log->save('contact-form', "NOT SENT website=$website->name lang=$language to=" . implode(',', $recipients) . ' ' . json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
	throw new ApiRouterException('The message could not be sent, please try again later', 503);
}

$log->save('contact-form', "sent website=$website->name lang=$language to=" . implode(',', $recipients));
return ['success' => true];
