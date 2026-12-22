<?php namespace ProcessWire;

/**
 * SvgSanitizer: makes uploaded SVG files safe to serve
 *
 * An SVG opened on its own is a document that can run scripts, on the domain of the
 * ProcessWire admin. Keeps only known drawing elements, and removes scripts, event handlers,
 * embedded HTML and links to other files. Called for every new file by
 * hooks/websites/sanitize-svg.php. The root .htaccess also sends a Content-Security-Policy
 * with every SVG, which covers files uploaded before this.
 *
 * Copyright 2026 by Ivan Milincic
 *
 */
class SvgSanitizer {

	const svgNs = 'http://www.w3.org/2000/svg';
	const xlinkNs = 'http://www.w3.org/1999/xlink';
	const xmlNs = 'http://www.w3.org/XML/1998/namespace';

	/** Elements kept (as written in SVG, case-sensitive), besides the filter primitives (fe…) */
	const elements = [
		'svg', 'g', 'defs', 'symbol', 'use', 'switch', 'view', 'title', 'desc', 'style', 'a',
		'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'image',
		'text', 'tspan', 'textPath', 'linearGradient', 'radialGradient', 'stop',
		'clipPath', 'mask', 'pattern', 'marker', 'filter',
		'animate', 'animateTransform', 'animateMotion', 'mpath', 'set',
	];

	/** Elements that change an attribute of another one */
	const animations = ['animate', 'animateTransform', 'animateMotion', 'set'];

	/**
	 * A safe version of an SVG
	 *
	 * @param string $svg
	 * @return string|null Null when it isn't an SVG that can be read
	 *
	 */
	public static function sanitize(string $svg): ?string {
		if(trim($svg) === '') return null;
		$errors = libxml_use_internal_errors(true);
		// Entities are resolved (Illustrator writes its namespaces as entities), never from a file or URL
		libxml_set_external_entity_loader(fn() => null);
		try {
			$dom = new \DOMDocument();
			$loaded = $dom->loadXML($svg, LIBXML_NONET | LIBXML_NOENT);
		} finally {
			libxml_set_external_entity_loader(null);
			libxml_clear_errors();
			libxml_use_internal_errors($errors);
		}
		$root = $loaded ? $dom->documentElement : null;
		if(!$root || $root->localName !== 'svg' || !self::isSvgNs($root)) return null;

		// Outside the root: the doctype, stylesheets (<?xml-stylesheet) and comments
		foreach(iterator_to_array($dom->childNodes) as $node) {
			if($node !== $root) $dom->removeChild($node);
		}
		self::clean($root);
		$out = $dom->saveXML($root);
		return is_string($out) ? $out . "\n" : null;
	}

	protected static function isSvgNs(\DOMElement $element): bool {
		return $element->namespaceURI === null || $element->namespaceURI === self::svgNs;
	}

	protected static function clean(\DOMElement $element): void {
		foreach(iterator_to_array($element->attributes) as $attribute) {
			if(!self::attributeAllowed($element, $attribute)) $element->removeAttributeNode($attribute);
		}
		foreach(iterator_to_array($element->childNodes) as $node) {
			if($node instanceof \DOMElement) {
				if(self::elementAllowed($node)) self::clean($node);
				else $element->removeChild($node);
			} else if(!$node instanceof \DOMText) { // CDATA is text too
				$element->removeChild($node);
			}
		}
	}

	protected static function elementAllowed(\DOMElement $element): bool {
		$name = $element->localName;
		if(!self::isSvgNs($element)) return false;
		if(!in_array($name, self::elements, true) && !preg_match('/^fe[A-Z][A-Za-z]+$/', $name)) return false;
		if($name === 'style') return self::cssAllowed($element->textContent);
		if(in_array($name, self::animations, true)) {
			// Could set a link to a script, or an event handler
			$target = strtolower(trim($element->getAttribute('attributeName')));
			if(str_contains($target, 'href') || str_starts_with($target, 'on')) return false;
		}
		return true;
	}

	protected static function attributeAllowed(\DOMElement $element, \DOMAttr $attribute): bool {
		$name = strtolower($attribute->localName);
		$ns = $attribute->namespaceURI;
		if($name === 'href' && ($ns === null || $ns === self::xlinkNs)) return self::hrefAllowed($element, $attribute->value);
		if($ns === self::xmlNs) return in_array($name, ['space', 'lang'], true);
		if($ns !== null || str_starts_with($name, 'on')) return false;
		return self::cssAllowed($attribute->value); // style, and fill="url(#a)", filter…
	}

	/** Parts of the same file; embedded bitmaps in images; web addresses in links */
	protected static function hrefAllowed(\DOMElement $element, string $value): bool {
		$value = trim($value);
		if($value === '' || $value[0] === '#') return true;
		if($element->localName === 'a') return (bool) preg_match('#^https?://#i', $value);
		if($element->localName !== 'image' && $element->localName !== 'feImage') return false;
		return (bool) preg_match('#^data:image/(png|jpe?g|gif|webp|avif);base64,#i', $value);
	}

	/** CSS that loads nothing from elsewhere */
	protected static function cssAllowed(string $css): bool {
		if(preg_match('/@import|javascript:|expression\s*\(/i', $css)) return false;
		return !preg_match('/url\(\s*(?!["\']?\s*(#|data:image\/(png|jpe?g|gif|webp|avif);|data:(font|application)\/[a-z0-9.+-]*(font|woff|ttf|otf)))/i', $css);
	}
}
