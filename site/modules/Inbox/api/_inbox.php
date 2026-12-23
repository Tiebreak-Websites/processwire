<?php namespace ProcessWire;

/**
 * Shared by the inbox endpoints: the website from the URL, for its users (`$inboxWebsite()`) or
 * only its admins (`$inboxWebsite(true)`)
 *
 * @var ApiRouter $apiRouter
 * @var Inbox $apiModule
 * @var array $params
 */
$apiRouter->requireLogin();
return fn(bool $admin = false): WebsitePage => $apiModule->cms()->website((string) $params['site'], $admin);
