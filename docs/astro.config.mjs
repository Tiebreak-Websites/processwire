// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// Inside DDEV the dev server is reached through the DDEV router on https://docs.ddev.site
// (additional hostname in .ddev/config.docs.yaml, routed to port 4322 by Traefik)
const ddevHost = process.env.DDEV_HOSTNAME?.split(',').find((host) => host.startsWith('docs.'));

// https://astro.build/config
export default defineConfig({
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
			title: 'CMS Documentation',
			customCss: ['@fontsource-variable/inter', './src/styles/custom.css'],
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
					label: 'Concepts',
					items: [
						{ label: 'Websites', slug: 'concepts/websites' },
						{ label: 'Pages', slug: 'concepts/pages' },
						{ label: 'Documents', slug: 'concepts/documents' },
						{ label: 'Blocks', slug: 'concepts/blocks' },
						{ label: 'Collections', slug: 'concepts/collections' },
						{ label: 'Menus', slug: 'concepts/menus' },
						{ label: 'Data tables', slug: 'concepts/data-tables' },
						{ label: 'Globals', slug: 'concepts/globals' },
						{ label: 'Published and hidden', slug: 'concepts/published-and-hidden' },
						{ label: 'Languages', slug: 'concepts/languages' },
						{ label: 'Users and access', slug: 'concepts/users-and-access' },
					],
				},
				{
					label: 'Using the CMS',
					items: [
						{ label: 'Getting around', slug: 'cms/getting-around' },
						{ label: 'Logging in', slug: 'cms/logging-in' },
						{ label: 'Your account', slug: 'cms/account' },
						{ label: 'Pages', slug: 'cms/pages' },
						{ label: 'Documents', slug: 'cms/documents' },
						{ label: 'Blocks on a page', slug: 'cms/blocks-on-pages' },
						{ label: 'Block types', slug: 'cms/block-builder' },
						{ label: 'Collections', slug: 'cms/collections' },
						{ label: 'Collection builder', slug: 'cms/collection-builder' },
						{ label: 'Snapshots', slug: 'cms/snapshots' },
						{ label: 'Menus', slug: 'cms/menus' },
						{ label: 'Data tables', slug: 'cms/data-tables' },
						{ label: 'Globals', slug: 'cms/globals' },
						{ label: 'Translating', slug: 'cms/translating' },
						{ label: 'The API button', slug: 'cms/api-button' },
						{ label: 'AI apps', slug: 'cms/ai-apps' },
						{ label: 'Set up an AI agent', slug: 'cms/ai-agent' },
					],
				},
				{
					label: 'Astro website',
					items: [
						{ label: 'Overview', slug: 'astro/overview' },
						{ label: 'Pages and templates', slug: 'astro/pages-and-templates' },
						{ label: 'Blocks', slug: 'astro/block-components' },
						{ label: 'Fetching content', slug: 'astro/api' },
						{ label: 'Local content and sync', slug: 'astro/local-and-api-content' },
						{ label: 'Languages', slug: 'astro/i18n' },
						{ label: 'Images', slug: 'astro/images' },
						{ label: 'Plexop', slug: 'astro/plexop' },
						{ label: 'Builds and deploying', slug: 'astro/builds' },
						{ label: 'Troubleshooting', slug: 'astro/troubleshooting' },
					],
				},
			],
		}),
	],
});
