<?php namespace ProcessWire;

/**
 * The documents section of the public website API (/api/{website}/documents/…)
 *
 * Built on WebsiteApi: only public documents (published, not hidden, active in the request
 * language; hidden ones with ?env=dev in development), text in the request language. None when
 * the module is off for the website (its container is missing, unpublished or hidden).
 *
 * ~~~~~
 * $documents = new DocumentsApi(WebsiteApi::forRequest($params['website']));
 * return $documents->api->cached(fn() => ['items' => $documents->documents()]);
 * ~~~~~
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class DocumentsApi {

	public function __construct(public readonly WebsiteApi $api) {}

	/**
	 * The container when the website shows documents: on (WebsiteApi::moduleContainer()) and not
	 * hidden (or showsHidden()), as data tables
	 */
	public function container(): ?Page {
		$container = $this->api->moduleContainer(Documents::name);
		if(!$container || $container->isTrash() || ($container->isHidden() && !$this->api->showsHidden())) return null;
		return $container;
	}

	/**
	 * The public documents in their order (the container's "Children sorted by"):
	 * [ { id, name, title, summary, pdf, published, modified, api } ], `pdf` being the PDF file or
	 * null, `api` the document's endpoint. None when documents are turned off.
	 *
	 * @return array[]
	 *
	 */
	public function documents(): array {
		$container = $this->container();
		if(!$container) return [];
		$out = [];
		foreach($this->api->publicChildren($container, 'template=' . Documents::templateDocument) as $document) {
			$data = $this->document($document);
			unset($data['body'], $data['seo']);
			$out[] = $data + ['api' => $this->api->endpoint(Documents::name . "/$document->name")];
		}
		return $out;
	}

	/**
	 * A public document by name, or null
	 */
	public function find(string $name): ?Page {
		$name = wire()->sanitizer->pageName($name);
		$container = $this->container();
		if($name === '' || !$container) return null;
		return $this->api->publicChild($container, "name=$name, template=" . Documents::templateDocument);
	}

	/**
	 * A document: { id, name, title, summary, body, pdf, seo, published, modified }
	 *
	 * Text in the request language (body: rich text HTML), `pdf` the PDF file (url, basename,
	 * filesize, …) or null: the language's own (pdf_es, a language alternate field) when it has
	 * one, else the default language's.
	 *
	 * @param Page $document
	 * @return array
	 *
	 */
	public function document(Page $document): array {
		$values = $this->api->fieldValues($document, ['summary', 'body', Documents::fieldPdf]);
		$pdf = $values->{Documents::fieldPdf} ?? null;
		if(is_array($pdf) && array_is_list($pdf)) $pdf = $pdf[0] ?? null;
		return [
			'id' => $document->id,
			'name' => $document->name,
			'title' => $this->api->titleOf($document),
			'summary' => (string) ($values->summary ?? ''),
			'body' => (string) ($values->body ?? ''),
			'pdf' => $pdf ?: null,
			'seo' => $this->api->seo($document),
			'published' => $this->api->publishedAt($document),
			'modified' => date('c', $document->modified),
		];
	}
}
