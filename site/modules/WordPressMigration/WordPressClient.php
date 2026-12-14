<?php namespace ProcessWire;

/**
 * WordPressClient: reads one WordPress site's REST API with an Application Password
 *
 * ~~~~~
 * $client = $wire->wire(new WordPressClient('https://wp.example.com/site/wp-json/', 'user', 'xxxx xxxx'));
 * $languages = $client->get('tiebreak/v1/migration/languages');
 * $pages = $client->all('wp/v2/pages', ['lang' => 'de', 'status' => 'any']);
 * ~~~~~
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class WordPressClient extends Wire {

	/** Items per request for paged lists (the REST API's maximum) */
	const perPage = 100;

	protected string $base;
	protected string $user;
	protected string $password;

	/**
	 * @param string $base The site's REST API root, e.g. https://wp.example.com/site/wp-json/
	 * @param string $user
	 * @param string $password Application Password
	 */
	public function __construct(string $base, string $user, string $password) {
		parent::__construct();
		$this->base = rtrim($base, '/') . '/';
		$this->user = $user;
		$this->password = $password;
	}

	public function base(): string {
		return $this->base;
	}

	/**
	 * GET a route and decode its JSON
	 *
	 * @param string $route e.g. "wp/v2/pages"
	 * @param array $query
	 * @param array|null $headers Response headers (lowercase names), set on return
	 * @return mixed
	 * @throws WireException On HTTP errors, with the API's message
	 *
	 */
	public function get(string $route, array $query = [], ?array &$headers = null): mixed {
		$url = $this->base . ltrim($route, '/');
		if(count($query)) $url .= (str_contains($url, '?') ? '&' : '?') . http_build_query($query);
		$curl = curl_init($url);
		$headers = [];
		if($this->user !== '') curl_setopt($curl, CURLOPT_USERPWD, "$this->user:$this->password");
		curl_setopt_array($curl, [
			CURLOPT_RETURNTRANSFER => true,
			CURLOPT_FOLLOWLOCATION => true,
			CURLOPT_TIMEOUT => 120,
			CURLOPT_HTTPHEADER => ['Accept: application/json'],
			CURLOPT_HEADERFUNCTION => function($curl, $line) use (&$headers) {
				$parts = explode(':', $line, 2);
				if(count($parts) === 2) $headers[strtolower(trim($parts[0]))] = trim($parts[1]);
				return strlen($line);
			},
		]);
		$body = curl_exec($curl);
		$code = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
		$error = curl_error($curl);
		curl_close($curl);
		if($body === false) throw new WireException("GET $route: $error");
		$data = json_decode((string) $body, true);
		if($code >= 400) {
			$message = is_array($data) ? (string) ($data['message'] ?? '') : '';
			$hint = match($code) {
				401 => ' (check the WordPress user and Application Password in the module settings)',
				403 => ' (the user must be an administrator of this site)',
				default => '',
			};
			throw new WireException("GET $route: HTTP $code" . ($message !== '' ? ": $message" : '') . $hint);
		}
		if($data === null && trim((string) $body) !== 'null') throw new WireException("GET $route: not JSON");
		return $data;
	}

	/**
	 * Every item of a paged list route (wp/v2/…), all pages of results
	 *
	 * @param string $route
	 * @param array $query
	 * @return array
	 *
	 */
	public function all(string $route, array $query = []): array {
		$items = [];
		$page = 1;
		do {
			$headers = [];
			$batch = $this->get($route, $query + ['per_page' => self::perPage, 'page' => $page], $headers);
			if(!is_array($batch)) break;
			array_push($items, ...$batch);
			$pages = (int) ($headers['x-wp-totalpages'] ?? 1);
			$page++;
		} while($page <= $pages);
		return $items;
	}

	/**
	 * Download a file to a path
	 *
	 * @param string $url
	 * @param string $path
	 * @throws WireException
	 */
	public function download(string $url, string $path): void {
		$fp = fopen($path, 'wb');
		if(!$fp) throw new WireException("Can't write $path");
		$curl = curl_init($url);
		curl_setopt_array($curl, [CURLOPT_FILE => $fp, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 300, CURLOPT_FAILONERROR => true]);
		$ok = curl_exec($curl);
		$error = curl_error($curl);
		curl_close($curl);
		fclose($fp);
		if(!$ok) {
			@unlink($path);
			throw new WireException("Download $url: $error");
		}
	}
}
