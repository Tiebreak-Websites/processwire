# @tiebreak-websites/create-website

Creates a website front end from the Tiebreak Astro starter. The website reads its pages,
blocks, menus and collections from the public API of the headless ProcessWire CMS.

```sh
npx @tiebreak-websites/create-website my-website
```

The package holds only this command. It downloads the starter (the `astro/` folder of the CMS
repository on GitHub) with your own git access, so you need access to the repository: an SSH key
on your GitHub account, or saved HTTPS credentials (`gh auth login`, then `gh auth setup-git`).
Git is needed.

The command asks for anything you leave out: the folder, the website's CMS API URL and whether
to install dependencies. It also works with
`pnpm create @tiebreak-websites/website`, `yarn create @tiebreak-websites/website`
and `bun create @tiebreak-websites/website`.

| Option | Does |
|---|---|
| `--api-url <url>` | Sets `API_URL` in `.env`, e.g. `https://cms.example.com/api/my-site/` |
| `--branch <name>` | Uses the starter from that branch or tag instead of the default branch |
| `--repo <url>` | Downloads from another repository (any git URL with an `astro/` folder) |
| `--install` / `--no-install` | Installs dependencies, or doesn't |
| `-y`, `--yes` | Uses the defaults for everything not given |

The created website starts fresh, with no git repository: run `git init` in it when you want
one. It needs Node 24 or newer. Its settings are in `.env`.

## Maintaining the package

New websites always get the starter as it is on the repository's default branch, so changing the
starter needs no new release. Publish only when this command changes:

```sh
cd packages/create-website
npm version patch      # or minor / major
npm publish
```

To try it before publishing: `npm pack`, then
`npx --package=./tiebreak-websites-create-website-x.y.z.tgz create-website`.
