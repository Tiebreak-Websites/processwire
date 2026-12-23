/**
 * Sidebar topics: the docs are split into the CMS (content model, ProcessWire API, access),
 * the website modules and the Astro front end. Each page belongs to one topic by its slug; the sidebar shows only
 * the current topic's groups and the switcher at the top of the sidebar (src/components/Sidebar.astro) moves between topics.
 */
export interface Topic {
	id: string;
	label: string;
	/** Starlight icon name */
	icon: string;
	/** Landing page of the topic */
	link: string;
	/** Top-level sidebar group labels (astro.config.mjs) that belong to the topic */
	groups?: string[];
	/** Slug prefix of the topic's pages */
	prefix?: string;
}

export const topics: Topic[] = [
	{ id: 'cms', label: 'CMS and API', icon: 'open-book', link: '/' },
	{ id: 'modules', label: 'Modules', icon: 'puzzle', link: '/modules/overview/', groups: ['Modules'], prefix: 'modules/' },
	{ id: 'astro', label: 'Astro', icon: 'astro', link: '/astro/setup/', groups: ['Astro'], prefix: 'astro/' },
];

/** The topic of a page, by its slug (route id); pages without a prefix match belong to the first topic */
export function getTopic(id: string): Topic {
	return topics.find((topic) => topic.prefix && id.startsWith(topic.prefix)) ?? topics[0];
}

/** Whether a top-level sidebar group belongs to a topic */
export function groupInTopic(label: string, topic: Topic): boolean {
	const owner = topics.find((t) => t.groups?.includes(label)) ?? topics[0];
	return owner.id === topic.id;
}
