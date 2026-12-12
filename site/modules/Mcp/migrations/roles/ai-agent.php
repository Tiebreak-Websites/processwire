<?php

namespace ProcessWire;

/**
 * Role ai-agent
 *
 * Lets a user work with an AI agent: connect an AI app (Claude, ChatGPT, Cursor…) to the MCP
 * server (/api/mcp/, permission mcp-use). The agent acts as that user: the websites in their
 * Websites field and what their website role (website-admin, website-editor) allows. Opt-in: a
 * superuser gives it. The same for a person who uses an AI agent and for a user that *is* an AI
 * agent (a separate user with a narrow website role and Websites, whose changes then show under
 * its own name in the logs).
 */
return [
	'mcp-use',
	'renamedFrom' => 'ai-user',
];
