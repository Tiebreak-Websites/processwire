# create-tiebreak-astro-website

Creates a website front end from the Tiebreak Astro starter. The website reads its pages,
blocks, menus and collections from the public API of the headless ProcessWire CMS.

```sh
npx create-tiebreak-astro-website my-website
```

The command asks for anything you leave out: the folder, the website's CMS API URL, whether to
install dependencies and whether to create a git repository. It also works with
`pnpm create tiebreak-astro-website`, `yarn create tiebreak-astro-website` and
`bun create tiebreak-astro-website`.

| Option | Does |
|---|---|
| `--api-url <url>` | Sets `API_URL` in `.env`, e.g. `https://cms.example.com/api/my-site/` |
| `--install` / `--no-install` | Installs dependencies, or doesn't |
| `--git` / `--no-git` | Creates a git repository with a first commit, or doesn't |
| `-y`, `--yes` | Uses the defaults for everything not given |

The created website needs Node 24 or newer. Its settings are in `.env`.

## Maintaining the package

The template is the `astro/` folder of the CMS repository. It is copied into `template/` when the
package is packed, so a release always has the starter as committed in git.

```sh
cd packages/create-tiebreak-astro-website
npm version patch      # or minor / major
npm publish            # runs `npm run build` first (prepack)
```

`npm run build` copies the template without publishing, and `npm pack` makes a tarball you can try
with `npx --package=./create-tiebreak-astro-website-x.y.z.tgz create-tiebreak-astro-website`.
