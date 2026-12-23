import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { getTopic, groupInTopic } from './topics';

type Entry = App.Locals['starlightRoute']['sidebar'][number];

function hrefs(entries: Entry[]): string[] {
	return entries.flatMap((entry) => (entry.type === 'group' ? hrefs(entry.entries) : [entry.href]));
}

/** Show only the current topic in the sidebar, and keep prev/next links inside it */
export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	const topic = getTopic(route.id);

	// A topic with a single group (Modules, Astro) shows that group's items at the top level
	const sidebar = route.sidebar.filter((entry) => groupInTopic(entry.label, topic));
	route.sidebar =
		topic.groups?.length === 1 && sidebar.length === 1 && sidebar[0].type === 'group'
			? sidebar[0].entries
			: sidebar;

	const inTopic = new Set(hrefs(route.sidebar));
	const { prev, next } = route.pagination;
	route.pagination = {
		prev: prev && inTopic.has(prev.href) ? prev : undefined,
		next: next && inTopic.has(next.href) ? next : undefined,
	};
});
