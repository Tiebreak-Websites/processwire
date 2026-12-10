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
			customCss: ['./src/styles/custom.css'],
			sidebar: [
				{
					label: 'Start here',
					items: [
						{ label: 'Introduction', slug: 'start/introduction' },
						{ label: 'How it fits together', slug: 'start/how-it-fits-together' },
					],
				},
				{
					label: 'Concepts',
					items: [
						{ label: 'Websites', slug: 'concepts/websites' },
						{ label: 'Pages', slug: 'concepts/pages' },
						{ label: 'Blocks', slug: 'concepts/blocks' },
						{ label: 'Collections', slug: 'concepts/collections' },
						{ label: 'Menus', slug: 'concepts/menus' },
						{ label: 'Published and hidden', slug: 'concepts/published-and-hidden' },
						{ label: 'Languages', slug: 'concepts/languages' },
						{ label: 'Users and access', slug: 'concepts/users-and-access' },
					],
				},
				{
					label: 'Using the CMS',
					items: [
						{ label: 'Logging in and finding your way', slug: 'cms/getting-around' },
						{ label: 'The API button', slug: 'cms/api-button' },
						{ label: 'Dashboard', slug: 'cms/dashboard' },
						{ label: 'Editing pages', slug: 'cms/pages' },
						{ label: 'Blocks on a page', slug: 'cms/blocks-on-pages' },
						{ label: 'Block types and the block builder', slug: 'cms/block-builder' },
						{ label: 'Collections', slug: 'cms/collections' },
						{ label: 'Menus', slug: 'cms/menus' },
						{ label: 'Website settings', slug: 'cms/settings' },
						{ label: 'Translating content', slug: 'cms/translating' },
					],
				},
				{
					label: 'Astro website',
					items: [
						{ label: 'Overview', slug: 'astro/overview' },
						{ label: 'Project structure', slug: 'astro/project-structure' },
						{ label: 'Dynamic pages', slug: 'astro/dynamic-pages' },
						{ label: 'Templates', slug: 'astro/templates' },
						{ label: 'Block components', slug: 'astro/block-components' },
						{ label: 'Components', slug: 'astro/components' },
						{ label: 'Fetching from the API', slug: 'astro/api' },
						{ label: 'Local and API content', slug: 'astro/local-and-api-content' },
						{ label: 'Languages and i18n', slug: 'astro/i18n' },
						{ label: 'Images', slug: 'astro/images' },
						{ label: 'Plexop', slug: 'astro/plexop' },
						{ label: 'Static and SSR builds', slug: 'astro/builds' },
						{ label: 'Troubleshooting', slug: 'astro/troubleshooting' },
					],
				},
			],
		}),
	],
});
