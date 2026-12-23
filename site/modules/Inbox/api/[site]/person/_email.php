<?php namespace ProcessWire;

/**
 * The email address of the person, from the body (not the URL: it would be in the server's logs)
 *
 * @var Inbox $apiModule
 * @var Modules $modules
 * @var array $body
 */
$data = $modules->get('Validation')->validate($body, ['email' => 'required|string|max:255']);
$email = $apiModule->email($data['email']);
if($email === '') throw new ApiRouterException('Validation failed', 422, ['email' => 'Must be a valid email address']);
return $email;
