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
					label: 'Getting started',
					items: [
						{ label: 'Quick start', slug: 'start/quick-start' },
						{ label: 'Project structure', slug: 'start/project-structure' },
						{ label: 'Workflow', slug: 'start/workflow' },
					],
				},
				{
					label: 'Content model',
					items: [
						{ label: 'Overview', slug: 'content/overview' },
						{ label: 'Websites', slug: 'content/websites' },
						{ label: 'Pages and page templates', slug: 'content/pages' },
						{ label: 'Blocks', slug: 'content/blocks' },
						{ label: 'Collections', slug: 'content/collections' },
						{ label: 'Menus', slug: 'content/menus' },
						{ label: 'Globals', slug: 'content/globals' },
						{ label: 'Data tables', slug: 'content/data-tables' },
						{ label: 'Documents', slug: 'content/documents' },
						{ label: 'Published and hidden', slug: 'content/status' },
						{ label: 'Languages', slug: 'content/languages' },
					],
				},
				{
					label: 'Front end',
					items: [
						{ label: 'Routing and templates', slug: 'frontend/routing' },
						{ label: 'Block components', slug: 'frontend/blocks' },
						{ label: 'Fetching content', slug: 'frontend/fetching' },
						{ label: 'Local content and sync', slug: 'frontend/local-content' },
						{ label: 'Languages', slug: 'frontend/languages' },
						{ label: 'Images and files', slug: 'frontend/images' },
						{ label: 'UI and styling', slug: 'frontend/ui' },
						{ label: 'Building with AI agents', slug: 'frontend/ai-agents' },
						{ label: 'Plexop', slug: 'frontend/plexop' },
					],
				},
				{
					label: 'Ship it',
					items: [
						{ label: 'Builds and deploys', slug: 'ship/builds' },
						{ label: 'Seeding a website', slug: 'ship/seeding' },
						{ label: 'Handing over', slug: 'ship/handover' },
						{ label: 'Troubleshooting', slug: 'ship/troubleshooting' },
					],
				},
			],
		}),
	],
});
