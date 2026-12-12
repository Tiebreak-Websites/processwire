/**
 * Basecoat UI components (src/components/basecoatui/<name>/): list them, delete the unused.
 *
 *   npm run ui                      list: used by the site or not
 *   npm run ui -- prune             delete every component the site doesn't use
 *   npm run ui -- remove a b        delete these (refused while a used file imports them)
 *
 * "Used": imported from a file outside src/components/basecoatui/ (the UI kit page
 * src/pages/guidelines/ui.astro and Demo.astro files don't count), directly or through
 * another used component. Imports are read from the source text, so a component chosen at
 * runtime (import.meta.glob, dynamic import) counts as unused.
 */
import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, relative, resolve, dirname, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const src = join(root, "src");
const uiDir = join(src, "components", "basecoatui");
const ignored = [join(src, "pages", "guidelines", "ui.astro")];

const files = (dir) =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? files(path) : /\.(astro|ts|js|mjs|tsx|jsx|mdx?)$/.test(name) ? [path] : [];
	});

const components = readdirSync(uiDir).filter((name) => statSync(join(uiDir, name)).isDirectory()).sort();

/** The component folder a path is in, or null */
const componentOf = (path) => {
	const rel = relative(uiDir, path);
	return rel.startsWith("..") ? null : rel.split(sep)[0] || null;
};

/** Components a file imports (relative paths or the @src alias) */
const importsOf = (file) => {
	const text = readFileSync(file, "utf8");
	const found = new Set();
	for (const [, spec] of text.matchAll(/(?:import|from)\s*["']([^"']+)["']/g)) {
		const path = spec.startsWith("@src/") ? join(src, spec.slice(5)) : spec.startsWith(".") ? resolve(dirname(file), spec) : null;
		const name = path && componentOf(path);
		if (name && components.includes(name)) found.add(name);
	}
	return found;
};

const isDemo = (file) => componentOf(file) && file.endsWith(`${sep}Demo.astro`);
const all = files(src).filter((file) => !ignored.includes(file) && !isDemo(file));

// Used: imported from outside basecoatui, then everything those components import
const used = new Set();
const queue = all.filter((file) => !componentOf(file)).flatMap((file) => [...importsOf(file)]);
while (queue.length) {
	const name = queue.pop();
	if (used.has(name)) continue;
	used.add(name);
	for (const file of all.filter((f) => componentOf(f) === name)) queue.push(...importsOf(file));
}

const [command, ...names] = process.argv.slice(2);

const remove = (list) => {
	for (const name of list) {
		rmSync(join(uiDir, name), { recursive: true });
		console.log(`removed ${name}`);
	}
};

if (!command || command === "list") {
	const width = Math.max(...components.map((name) => name.length));
	for (const name of components) console.log(`${name.padEnd(width)}  ${used.has(name) ? "used" : "-"}`);
	console.log(`\n${used.size} of ${components.length} used. "npm run ui -- prune" deletes the others.`);
} else if (command === "prune") {
	const unused = components.filter((name) => !used.has(name));
	remove(unused);
	console.log(unused.length ? `\n${unused.length} removed, ${used.size} kept.` : "Nothing to remove.");
} else if (command === "remove") {
	const unknown = names.filter((name) => !components.includes(name));
	const inUse = names.filter((name) => used.has(name));
	if (!names.length || unknown.length || inUse.length) {
		if (!names.length) console.error("Name the components to remove.");
		if (unknown.length) console.error(`Unknown: ${unknown.join(", ")}`);
		if (inUse.length) console.error(`Used by the site: ${inUse.join(", ")}`);
		process.exit(1);
	}
	remove(names);
} else {
	console.error(`Unknown command "${command}". Use: list, prune, remove <names>.`);
	process.exit(1);
}
