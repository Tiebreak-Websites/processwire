// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';

// A variable from the environment, else the project's .env
const envFile = (() => { try { return readFileSync(new URL('../.env', import.meta.url), 'utf8'); } catch { return ''; } })();
const envValue = (/** @type {string} */ name) =>
	(process.env[name] ?? envFile.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2');

/**
 * The brand, as in the CMS app: the home page's title in the ProcessWire admin (GET
 * /api/cms/settings/ on Core, read once per build or dev server start), else VITE_CMS_NAME, else
 * CMS. Core is tried for up to 30 s in dev (DDEV starts both at once), 3 times in a build.
 * @returns {Promise<string>}
 */
async function brandName() {
	const coreUrl = envValue('VITE_API_URL') || envValue('CMS_API_PROXY') || 'https://processwire.ddev.site';
	const url = new URL('/api/cms/settings/', coreUrl);
	// DDEV's certificate isn't trusted inside its containers
	const options = { headers: { Accept: 'application/json' }, timeout: 5000, rejectUnauthorized: !/(^|\.)(ddev\.site|localhost)$/.test(url.hostname) };
	const read = () => new Promise((done, fail) => {
		const request = (url.protocol === 'https:' ? https : http).get(url, options, (response) => {
			if (response.statusCode !== 200) { response.resume(); return fail(new Error(`HTTP ${response.statusCode}`)); }
			let data = '';
			response.setEncoding('utf8');
			response.on('data', (chunk) => (data += chunk));
			response.on('end', () => done(data));
		});
		request.on('timeout', () => request.destroy(new Error('timed out')));
		request.on('error', fail);
	});
	const attempts = process.argv.includes('build') ? 3 : 30;
	let error;
	for (let attempt = 1; attempt <= attempts; attempt++) {
		try {
			const name = JSON.parse(String(await read())).name;
			return (typeof name === 'string' ? name.trim() : '') || envValue('VITE_CMS_NAME') || 'CMS';
		} catch (e) {
			error = e;
			if (attempt < attempts) await new Promise((wait) => setTimeout(wait, 1000));
		}
	}
	console.warn(`Brand: ${url.href} not read (${error instanceof Error ? error.message : error}), using VITE_CMS_NAME`);
	return envValue('VITE_CMS_NAME') || 'CMS';
}

const cmsName = await brandName();

// Inside DDEV the dev server is reached through the DDEV router on https://docs.ddev.site
// (additional hostname in .ddev/config.docs.yaml, routed to port 4322 by Traefik)
const ddevHost = process.env.DDEV_HOSTNAME?.split(',').find((host) => host.startsWith('docs.'));

// https://astro.build/config
export default defineConfig({
	redirects: {
		'/content/sheet-and-costs/': '/modules/sheet-and-costs/',
	},
	server: {
		host: '0.0.0.0',
		port: 4322,
		allowedHosts: ddevHost ? [ddevHost] : [],
	},

	vite: {
		server: {
			strictPort: true,
			hmr: ddevHost ? { host: ddevHost, clientPort: 443, protocol: 'wss' } : undefined,
		},
	},

	devToolbar: {
		enabled: false,
	},

	integrations: [
		starlight({
			title: cmsName,
			customCss: ['@fontsource-variable/inter', './src/styles/custom.css'],
			// Sidebar topics (CMS and API / Modules / Astro) with a switcher on top of the sidebar: src/topics.ts
			routeMiddleware: './src/routeData.ts',
			components: { Sidebar: './src/components/Sidebar.astro' },
			// Internal docs: keep them out of search engines. No robots.txt Disallow: crawlers must read this tag
			head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' } }],
			expressiveCode: {
				styleOverrides: {
					borderRadius: '0.75rem',
					borderColor: 'var(--sl-color-hairline)',
					codeFontSize: '0.8125rem',
					frames: { shadowColor: 'transparent' },
				},
			},
			sidebar: [
				{ label: 'Introduction', link: '/' },
				{
					label: 'Content model',
					items: [
						{ label: 'Overview', slug: 'content/overview' },
						{ label: 'Websites', slug: 'content/websites' },
						{ label: 'Pages', slug: 'content/pages' },
						{ label: 'Templates', slug: 'content/templates' },
						{ label: 'Blocks', slug: 'content/blocks' },
						{ label: 'Collections', slug: 'content/collections' },
						{ label: 'Menus', slug: 'content/menus' },
						{ label: 'Globals', slug: 'content/globals' },
						{ label: 'Data tables', slug: 'content/data-tables' },
						{ label: 'Published and hidden', slug: 'content/status' },
						{ label: 'Languages', slug: 'content/languages' },
					],
				},
				{
					label: 'Modules',
					items: [
						{ label: 'Overview', slug: 'modules/overview' },
						{ label: 'Building a module', slug: 'modules/building' },
						{ label: 'Blueprint', slug: 'modules/blueprint' },
						{ label: 'Documents', slug: 'modules/documents' },
						{ label: 'Sheet and costs', slug: 'modules/sheet-and-costs' },
						{ label: 'Inbox', slug: 'modules/inbox' },
					],
				},
				{
					label: 'ProcessWire API',
					items: [
						{ label: 'Overview', slug: 'api/overview' },
						{ label: 'JsonApi', slug: 'api/json-api' },
						{ label: 'ApiRouter', slug: 'api/api-router' },
						{ label: 'Custom endpoints', slug: 'api/site-endpoints' },
						{
							label: 'Website API',
							items: [
								{ label: 'Overview', slug: 'api/website/overview' },
								{ label: 'Pages', slug: 'api/website/pages' },
								{ label: 'Block types', slug: 'api/website/blocks' },
								{ label: 'Collections', slug: 'api/website/collections' },
								{ label: 'Menus', slug: 'api/website/menus' },
								{ label: 'Globals', slug: 'api/website/globals' },
								{ label: 'Data tables', slug: 'api/website/data-tables' },
								{ label: 'Sheet and costs', slug: 'api/website/sheet-and-costs' },
								{ label: 'Documents', slug: 'api/website/documents' },
								{ label: 'OpenAPI and types', slug: 'api/website/openapi' },
							],
						},
						{
							label: 'Network API',
							items: [
								{ label: 'Overview', slug: 'api/network/overview' },
								{ label: 'Contact form', slug: 'api/network/contact-form' },
							],
						},
					],
				},
				{
					label: 'Access and AI',
					items: [
						{ label: 'Users and roles', slug: 'access/users' },
						{ label: 'Login', slug: 'access/login' },
						{ label: 'MCP server', slug: 'access/mcp' },
						{ label: 'Connecting AI apps', slug: 'access/connectors' },
					],
				},
				{
					label: 'Astro',
					items: [
						{ label: 'Getting started', slug: 'astro/setup' },
						{ label: 'Routing and templates', slug: 'astro/routing' },
						{ label: 'Block components', slug: 'astro/blocks' },
						{ label: 'Fetching content', slug: 'astro/fetching' },
						{ label: 'Local content and sync', slug: 'astro/local-content' },
						{ label: 'Seeding a website', slug: 'astro/seeding' },
						{ label: 'Languages', slug: 'astro/languages' },
						{ label: 'Images and files', slug: 'astro/images' },
						{ label: 'UI and styling', slug: 'astro/ui' },
						{ label: 'Builds and deploys', slug: 'astro/builds' },
						{ label: 'Building with AI agents', slug: 'astro/ai-agents' },
						{ label: 'Plexop', slug: 'astro/plexop' },
						{ label: 'Troubleshooting', slug: 'astro/troubleshooting' },
					],
				},
			],
		}),
	],
});
