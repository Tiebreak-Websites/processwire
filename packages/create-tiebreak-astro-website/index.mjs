#!/usr/bin/env node
/**
 * npx create-tiebreak-astro-website [directory] [options]
 *
 * Creates a website front end from the Tiebreak Astro starter.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const templateDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'template');

/** Files stored under other names in the package (see scripts/build-template.mjs) */
const RENAMES = {
	_gitignore: '.gitignore',
	_npmrc: '.npmrc',
	'_package-lock.json': 'package-lock.json',
};

const HELP = `
Create a website front end from the Tiebreak Astro starter.

Usage
  npx create-tiebreak-astro-website [directory] [options]

Options
  --api-url <url>   The website's CMS API, e.g. https://cms.example.com/api/my-site/
  --install         Install dependencies without asking
  --no-install      Don't install dependencies
  --git             Create a git repository without asking
  --no-git          Don't create a git repository
  -y, --yes         Use the defaults for everything not given
  -h, --help        Show this help
`;

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const bold = (s) => (color ? `\x1b[1m${s}\x1b[22m` : s);
const dim = (s) => (color ? `\x1b[2m${s}\x1b[22m` : s);
const green = (s) => (color ? `\x1b[32m${s}\x1b[39m` : s);
const red = (s) => (color ? `\x1b[31m${s}\x1b[39m` : s);

function fail(message) {
	console.error(red(`✖ ${message}`));
	process.exit(1);
}

function parseArgs(argv) {
	const opts = { dir: undefined, apiUrl: undefined, install: undefined, git: undefined, yes: false };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		const [flag, inline] = arg.startsWith('--') && arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
		switch (flag) {
			case '-h':
			case '--help':
				console.log(HELP);
				process.exit(0);
			case '-y':
			case '--yes':
				opts.yes = true;
				break;
			case '--install':
				opts.install = true;
				break;
			case '--no-install':
				opts.install = false;
				break;
			case '--git':
				opts.git = true;
				break;
			case '--no-git':
				opts.git = false;
				break;
			case '--api-url':
				opts.apiUrl = inline ?? argv[++i];
				if (!opts.apiUrl) fail('--api-url needs a value');
				break;
			default:
				if (flag.startsWith('-')) fail(`Unknown option ${flag}. See --help.`);
				if (opts.dir !== undefined) fail(`Unexpected argument ${arg}. See --help.`);
				opts.dir = arg;
		}
	}
	return opts;
}

/** The package manager this was run with (npx / pnpm dlx / yarn create / bun create) */
function packageManager() {
	const agent = process.env.npm_config_user_agent ?? '';
	for (const name of ['pnpm', 'yarn', 'bun']) if (agent.startsWith(name)) return name;
	return 'npm';
}

function isEmptyDir(dir) {
	if (!fs.existsSync(dir)) return true;
	return fs.readdirSync(dir).every((f) => f === '.git' || f === '.DS_Store');
}

function packageName(dir) {
	const name = path
		.basename(path.resolve(dir))
		.toLowerCase()
		.replace(/[^a-z0-9._~-]+/g, '-')
		.replace(/^[._-]+|-+$/g, '');
	return name || 'website';
}

function copyTemplate(dest) {
	const filesDir = path.join(templateDir, 'files');
	if (!fs.existsSync(filesDir)) fail('The package has no template. Reinstall it, or run `npm run build` in its folder.');

	for (const entry of fs.readdirSync(filesDir, { recursive: true, withFileTypes: true })) {
		if (!entry.isFile()) continue;
		const parent = entry.parentPath ?? entry.path;
		const rel = path.relative(filesDir, path.join(parent, entry.name));
		const out = path.join(dest, path.dirname(rel), RENAMES[entry.name] ?? entry.name);
		fs.mkdirSync(path.dirname(out), { recursive: true });
		fs.copyFileSync(path.join(parent, entry.name), out);
	}

	// Symlinks (e.g. .claude/skills/* → .agents/skills/*); copies where symlinks aren't allowed (Windows)
	const symlinksFile = path.join(templateDir, 'symlinks.json');
	const symlinks = fs.existsSync(symlinksFile) ? JSON.parse(fs.readFileSync(symlinksFile, 'utf8')) : [];
	for (const link of symlinks) {
		const out = path.join(dest, link.path);
		const target = path.resolve(path.dirname(out), link.target);
		fs.mkdirSync(path.dirname(out), { recursive: true });
		const isDir = fs.existsSync(target) && fs.statSync(target).isDirectory();
		try {
			fs.symlinkSync(link.target, out, isDir ? 'dir' : 'file');
		} catch {
			if (fs.existsSync(target)) fs.cpSync(target, out, { recursive: true });
		}
	}
}

function setEnv(file, values) {
	let text = fs.readFileSync(file, 'utf8');
	for (const [key, value] of Object.entries(values)) {
		const line = `${key}=${value}`;
		const re = new RegExp(`^${key}=.*$`, 'm');
		text = re.test(text) ? text.replace(re, line) : `${text.trimEnd()}\n${line}\n`;
	}
	fs.writeFileSync(file, text);
}

function run(cmd, args, cwd) {
	const result = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
	return result.status === 0;
}

async function main() {
	const opts = parseArgs(process.argv.slice(2));
	const interactive = process.stdin.isTTY && !opts.yes;
	const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : null;

	const ask = async (question, fallback) => {
		if (!rl) return fallback;
		const answer = (await rl.question(`${bold('?')} ${question} ${dim(`(${fallback})`)} `)).trim();
		return answer || fallback;
	};
	const confirm = async (question, fallback) => {
		if (!rl) return fallback;
		const answer = (await rl.question(`${bold('?')} ${question} ${dim(fallback ? '(Y/n)' : '(y/N)')} `)).trim().toLowerCase();
		return answer ? answer.startsWith('y') : fallback;
	};

	console.log(`\n${bold('Tiebreak Astro website')}\n`);

	const dir = opts.dir ?? (await ask('Where should the website be created?', 'my-website'));
	const dest = path.resolve(dir);
	if (!isEmptyDir(dest)) fail(`${dir} is not empty. Pick a new or empty folder.`);

	const exampleEnv = fs.readFileSync(path.join(templateDir, 'files', '.env.example'), 'utf8');
	const defaultApiUrl = exampleEnv.match(/^API_URL=(.*)$/m)?.[1] ?? '';
	const apiUrl = opts.apiUrl ?? (await ask("The website's CMS API URL", defaultApiUrl));

	const pm = packageManager();
	const install = opts.install ?? (await confirm(`Install dependencies with ${pm}?`, true));
	const git = opts.git ?? (await confirm('Create a git repository?', true));
	rl?.close();

	// Files
	fs.mkdirSync(dest, { recursive: true });
	copyTemplate(dest);

	const pkgFile = path.join(dest, 'package.json');
	const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
	pkg.name = packageName(dest);
	pkg.version = '0.0.1';
	pkg.private = true;
	fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');

	const lockFile = path.join(dest, 'package-lock.json');
	if (pm !== 'npm') fs.rmSync(lockFile, { force: true });
	else if (fs.existsSync(lockFile)) {
		const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
		lock.name = pkg.name;
		if (lock.packages?.['']) lock.packages[''].name = pkg.name;
		fs.writeFileSync(lockFile, JSON.stringify(lock, null, 2) + '\n');
	}

	const envFile = path.join(dest, '.env');
	fs.copyFileSync(path.join(dest, '.env.example'), envFile);
	if (apiUrl) setEnv(envFile, { API_URL: apiUrl });

	console.log(`\n${green('✔')} Created ${bold(path.relative(process.cwd(), dest) || '.')}`);

	if (install) {
		console.log(`\n${dim(`${pm} install`)}`);
		if (!run(pm, ['install'], dest)) console.error(red(`\n✖ ${pm} install failed. Run it again in the folder.`));
	}

	if (git && !fs.existsSync(path.join(dest, '.git'))) {
		const ok = spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0;
		if (ok) {
			const quiet = { cwd: dest, stdio: 'ignore' };
			spawnSync('git', ['init', '-q'], quiet);
			spawnSync('git', ['add', '-A'], quiet);
			const committed = spawnSync('git', ['commit', '-q', '-m', 'Initial commit from create-tiebreak-astro-website'], quiet).status === 0;
			console.log(`${green('✔')} Git repository created${committed ? '' : ' (nothing committed: set your git user.name and user.email)'}`);
		}
	}

	const cd = path.relative(process.cwd(), dest);
	const runCmd = pm === 'npm' ? 'npm run' : pm;
	console.log(`
${bold('Next steps')}
${cd ? `  cd ${cd.includes(' ') ? `"${cd}"` : cd}\n` : ''}${install ? '' : `  ${pm} install\n`}  ${runCmd} dev

Settings are in ${bold('.env')}: API_URL, SITE_DOMAIN, BRAND, CONTENT_SOURCE, ASTRO_SSR.
Node 24 or newer is needed to run the website.
`);
}

main().catch((err) => fail(err?.message ?? String(err)));
