# create-tiebreak-astro-website

Creates a website front end from the Tiebreak Astro starter. The website reads its pages,
blocks, menus and collections from the public API of the headless ProcessWire CMS.

```sh
npx create-tiebreak-astro-website my-website
```

The package holds only this command. It downloads the starter (the `astro/` folder of the CMS
repository on GitHub) with your own git access, so you need access to the repository: an SSH key
on your GitHub account, or saved HTTPS credentials (`gh auth login`, then `gh auth setup-git`).
Git is needed.

The command asks for anything you leave out: the folder, the website's CMS API URL, whether to
install dependencies and whether to create a git repository. It also works with
`pnpm create tiebreak-astro-website`, `yarn create tiebreak-astro-website` and
`bun create tiebreak-astro-website`.

| Option | Does |
|---|---|
| `--api-url <url>` | Sets `API_URL` in `.env`, e.g. `https://cms.example.com/api/my-site/` |
| `--branch <name>` | Uses the starter from that branch or tag instead of the default branch |
| `--repo <url>` | Downloads from another repository (any git URL with an `astro/` folder) |
| `--install` / `--no-install` | Installs dependencies, or doesn't |
| `--git` / `--no-git` | Creates a git repository with a first commit, or doesn't |
| `-y`, `--yes` | Uses the defaults for everything not given |

The created website needs Node 24 or newer. Its settings are in `.env`.

## Maintaining the package

New websites always get the starter as it is on the repository's default branch, so changing the
starter needs no new release. Publish only when this command changes:

```sh
cd packages/create-tiebreak-astro-website
npm version patch      # or minor / major
npm publish
```

To try it before publishing: `npm pack`, then
`npx --package=./create-tiebreak-astro-website-x.y.z.tgz create-tiebreak-astro-website`.
