<?php namespace ProcessWire;

/**
 * Add a website (CMS app)
 *
 * Body: { title, name, languages, templates }. `name` is its API path (/api/{name}/),
 * `languages` are language names, the website's default first, `templates` the page templates
 * it offers. The website is unpublished and gets its containers. For superusers and network
 * administrators. 201 with { id, name, title }.
 */
$run = require __DIR__ . '/_network.php';
$data = $modules->get('Validation')->validate($body, [
	'title' => 'required|string|max:255',
	'name' => 'required|string|max:128',
	'languages' => 'required|array|min:1',
	'languages.*' => 'string|max:128',
	'templates' => 'required|array|min:1',
	'templates.*' => 'string|max:128',
]);
$website = $run(fn(Websites $websites) => $websites->addWebsite($data['title'], $data['name'], $data['languages'], $data['templates']));
$apiRouter->json(['id' => $website->id, 'name' => $website->name, 'title' => (string) $website->getUnformatted('title')], 201);
