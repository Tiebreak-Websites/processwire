<?php namespace ProcessWire;

/**
 * Change a website's languages and page templates (CMS app)
 *
 * Body: { languages?, templates? }, as when adding a website: language names, the website's
 * default first; page template names. Content in a language that is taken off is kept. The
 * website's other settings are fields, written through JsonApi. For superusers and network
 * administrators. Returns { languages, templates }.
 */
$run = require dirname(__DIR__) . '/_network.php';
$data = $modules->get('Validation')->validate($body, [
	'languages' => 'sometimes|required|array|min:1',
	'languages.*' => 'string|max:128',
	'templates' => 'sometimes|required|array|min:1',
	'templates.*' => 'string|max:128',
]);
$website = $pages->get('parent=1, template=website, include=all, name=' . $sanitizer->selectorValue($sanitizer->pageName((string) $params['website'])));
if (!$website instanceof WebsitePage || !$website->id) throw new ApiRouterException('Website not found', 404);
$run(fn(Websites $websites) => $websites->saveWebsiteSetup($website, $data['languages'] ?? null, $data['templates'] ?? null));
return ['languages' => $website->languageNames(), 'templates' => $website->pageTemplates()];
