<?php namespace ProcessWire;

/**
 * A change that breaks a rule of the website structure (see site/AGENTS.md)
 *
 * Thrown from save hooks. Code 422: JsonApi answers with the message and `errors`
 * (field name => message); the ProcessWire admin shows the message.
 *
 */
class WebsiteRuleException extends WireException {

	/**
	 * Errors per field: field name => message
	 *
	 * @var array<string, string>
	 *
	 */
	public array $errors = [];

	/**
	 * @param string $message
	 * @param array<string, string> $errors Field name => message
	 *
	 */
	public function __construct(string $message, array $errors = []) {
		parent::__construct($message, 422);
		$this->errors = $errors;
	}
}
