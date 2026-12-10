#!/usr/bin/env node
/**
 * Copies the Astro starter (astro/ in this repository) into template/.
 *
 * Only files committed to git are copied, so .env, node_modules, dist and
 * .astro never end up in the package. npm leaves some files out of packages
 * (.gitignore, package-lock.json), so they are stored under other names and
 * renamed back by index.mjs. npm doesn't pack symlinks either, so they are
 * listed in template/symlinks.json and recreated by index.mjs.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.resolve(pkgDir, '../..');
const sourceDir = path.join(repoDir, 'astro');
const templateDir = path.join(pkgDir, 'template');
const filesDir = path.join(templateDir, 'files');

/** Files npm leaves out of packages: name → packed name (index.mjs has the same list) */
const RENAMES = {
	'.gitignore': '_gitignore',
	'.npmrc': '_npmrc',
	'package-lock.json': '_package-lock.json',
};

const listed = execFileSync('git', ['ls-files', '-z', '--', 'astro'], { cwd: repoDir, encoding: 'utf8' })
	.split('\0')
	.filter(Boolean);

if (!listed.length) {
	console.error('No committed files found in astro/');
	process.exit(1);
}

fs.rmSync(templateDir, { recursive: true, force: true });
fs.mkdirSync(filesDir, { recursive: true });

const symlinks = [];
let count = 0;

for (const file of listed) {
	const rel = path.relative('astro', file);
	const src = path.join(sourceDir, rel);
	if (!fs.existsSync(src) && !isSymlink(src)) continue; // deleted but not committed yet
	const stat = fs.lstatSync(src);
	const relPosix = rel.split(path.sep).join('/');

	if (stat.isSymbolicLink()) {
		symlinks.push({ path: relPosix, target: fs.readlinkSync(src).split(path.sep).join('/') });
		continue;
	}

	const base = path.basename(rel);
	const packedRel = path.join(path.dirname(rel), RENAMES[base] ?? base);
	const dest = path.join(filesDir, packedRel);
	fs.mkdirSync(path.dirname(dest), { recursive: true });
	fs.copyFileSync(src, dest);
	if (stat.mode & 0o111) fs.chmodSync(dest, stat.mode & 0o777);
	count++;
}

fs.writeFileSync(path.join(templateDir, 'symlinks.json'), JSON.stringify(symlinks, null, '\t') + '\n');

console.log(`template/: ${count} files and ${symlinks.length} symlinks from astro/`);

function isSymlink(p) {
	try {
		return fs.lstatSync(p).isSymbolicLink();
	} catch {
		return false;
	}
}
