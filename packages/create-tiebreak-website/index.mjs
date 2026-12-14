#!/usr/bin/env node
/**
 * npx create-tiebreak-astro-website [directory] [options]
 *
 * Creates a website front end from the Tiebreak Astro starter.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';

/** The repository that holds the starter, and its folder */
const REPO = 'ivmtb/processwire';
const REPO_URLS = [`git@github.com:${REPO}.git`, `https://github.com/${REPO}.git`];
const STARTER_DIR = 'astro';

const HELP = `
Create a website front end from the Tiebreak Astro starter.
The starter is downloaded from GitHub with your own git access (SSH key or
saved HTTPS credentials), so you need access to the repository.

Usage
  npx create-tiebreak-astro-website [directory] [options]

Options
  --api-url <url>   The website's CMS API, e.g. https://cms.example.com/api/my-site/
  --branch <name>   Branch or tag of the starter to use (default: the default branch)
  --repo <url>      Repository to download from (default: ${REPO} on GitHub)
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
	const opts = { dir: undefined, apiUrl: undefined, branch: undefined, repo: undefined, install: undefined, git: undefined, yes: false };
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
			case '--branch':
			case '--repo': {
				const key = flag.slice(2);
				opts[key] = inline ?? argv[++i];
				if (!opts[key]) fail(`${flag} needs a value`);
				break;
			}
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

/** Runs git without prompts; returns its stderr on failure, null on success */
function git(args, cwd) {
	const result = spawnSync('git', args, {
		cwd,
		encoding: 'utf8',
		env: {
			...process.env,
			GIT_TERMINAL_PROMPT: '0',
			GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? 'ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new',
		},
	});
	if (result.error) return result.error.message;
	return result.status === 0 ? null : result.stderr.trim() || `git ${args[0]} failed`;
}

/**
 * Downloads the starter folder from the repository into dest: a shallow, sparse clone
 * of only that folder, tried over SSH and then HTTPS, so private repositories work
 * with the person's own access.
 */
function downloadStarter(dest, { repo, branch }) {
	if (spawnSync('git', ['--version'], { stdio: 'ignore' }).status !== 0) {
		throw new Error('git is needed to download the starter. Install git and try again.');
	}

	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'create-tiebreak-astro-'));
	try {
		const urls = repo ? [repo] : REPO_URLS;
		const errors = [];
		let cloned = false;
		for (const url of urls) {
			const checkout = path.join(tmp, 'repo');
			fs.rmSync(checkout, { recursive: true, force: true });
			const args = ['clone', '--quiet', '--depth', '1', '--filter=blob:none', '--sparse'];
			if (branch) args.push('--branch', branch);
			const error = git([...args, url, checkout], tmp);
			if (error) {
				errors.push(`${url}: ${error.replace(/\s+/g, ' ')}`);
				continue;
			}
			const sparseError = git(['sparse-checkout', 'set', STARTER_DIR], checkout);
			if (sparseError) throw new Error(`Couldn't download ${STARTER_DIR}/: ${sparseError}`);
			cloned = true;
			break;
		}
		if (!cloned) {
			throw new Error(
				`Couldn't download the starter from ${repo ?? `github.com/${REPO}`}.\n` +
					`  You need access to the repository, with an SSH key or saved HTTPS credentials\n` +
					`  (e.g. \`gh auth login\` and \`gh auth setup-git\`).\n\n  ` +
					errors.join('\n  '),
			);
		}

		const source = path.join(tmp, 'repo', STARTER_DIR);
		if (!fs.existsSync(path.join(source, 'package.json'))) {
			throw new Error(`${STARTER_DIR}/ in the repository has no package.json${branch ? ` on ${branch}` : ''}.`);
		}

		fs.mkdirSync(dest, { recursive: true });
		for (const entry of fs.readdirSync(source)) {
			try {
				// Keeps symlinks (.claude/skills/* → .agents/skills/*) as they are
				fs.cpSync(path.join(source, entry), path.join(dest, entry), { recursive: true, verbatimSymlinks: true });
			} catch {
				// Where symlinks aren't allowed (Windows without developer mode), copy their targets
				fs.cpSync(path.join(source, entry), path.join(dest, entry), { recursive: true, dereference: true });
			}
		}
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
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
		const hint = fallback ? ` ${dim(`(${fallback})`)}` : '';
		const answer = (await rl.question(`${bold('?')} ${question}${hint} `)).trim();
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

	const apiUrl = opts.apiUrl ?? (await ask("The website's CMS API URL (Enter to set it later in .env)", ''));

	const pm = packageManager();
	const install = opts.install ?? (await confirm(`Install dependencies with ${pm}?`, true));
	const git = opts.git ?? (await confirm('Create a git repository?', true));
	rl?.close();

	// Files
	console.log(`\n${dim(`Downloading the starter from ${opts.repo ?? `github.com/${REPO}`}…`)}`);
	const created = !fs.existsSync(dest);
	try {
		downloadStarter(dest, opts);
	} catch (err) {
		if (created) fs.rmSync(dest, { recursive: true, force: true });
		throw err;
	}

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
