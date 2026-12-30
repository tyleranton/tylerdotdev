# tyler.dev

Eleventy generates static HTML from Nunjucks layouts and Markdown. The build uses Node 24 and npm. It reads no Obsidian vault or external content.

## Theme

Phosphene generates `src/phosphene.css` for the browser and `scripts/phosphene.json` for Eleventy, SVGs, diagrams and cards. Keep both files with the website. Update them together with `phosphene sync website` from the design system project after building and checking it. Restart the dev server after syncing so imported JSON is refreshed. Layout and artwork geometry stay here. The logo and card artwork use site-specific colors in `scripts/brand.js`.

Edit `src/favicon.njk` to change the icon. Each build renders `/favicon.svg` for the writing header and uses that SVG to generate `/favicon.ico` at 16, 32, 48 and 64 pixels.

## Run locally

```sh
nix develop
npm ci --ignore-scripts
npm run dev
```

With Node 24 and npm already installed, skip the first command. Open http://127.0.0.1:8080/ (override with `PORT`). The development server watches the site and serves `_preview/` on loopback. It marks preview pages noindex. An empty site hides the homepage writing section.

## Preview a post

Keep private notes and outlines apart from the article. In another terminal with the project toolchain, import one Markdown file with YAML front matter containing `type: article`. The title defaults to its filename. Choose a stable lowercase slug independent of the title.

```sh
npm run preview -- "/path/to/Article title.md" --slug example-post
```

Open `/writing/example-post/`. Repeat after editing the source. The command refreshes a Git-ignored copy in `drafts/`. It does not edit the source or sync the whole vault. Supply `--series "Series name" --part 1` together for a series. Optional `--description` sets a summary for sharing and RSS. These fields and the slug may also live in the source front matter.

For a series listed in `scripts/series.js`, use its exact title with `--series` and the next part number. The overview lists parts in numerical order. Each part lives under the series URL with its own slug. The first AI usage limits post keeps its original source filename and RSS ID, with a front matter `slug` for the new URL.

Use ordinary Markdown links. Resolve private wikilinks and comments first. Use fenced `mermaid` blocks for build-time SVG diagrams. Include Mermaid accessibility titles and descriptions where appropriate. No Mermaid code is shipped to readers.

## Prepare a release

```sh
npm run export -- "/path/to/Article title.md" --slug example-post --date 2026-01-01
npm test
npm run build
```

Use the intended publication date and the same series and summary flags as the preview. Export creates `posts/example-post.md` with public metadata and the full body. It refuses to overwrite a public file. Edit that file directly for subsequent changes. A published file takes precedence over any local preview with the same slug.

Only put public material in `posts/`. Files there are part of Git history. Production includes entries marked `status: published` with an ISO date. Dates control ordering, not scheduling. Inspect the diff and the built `_site/` before publishing. Neither command commits, pushes, or changes the source note.

## Link previews

Eleventy renders 1200 × 630 PNGs using the local JetBrains Mono fonts and shared SVG logo. The homepage and archive share `/og-image.<hash>.png`. Posts and series have their own cards under their permalinks. The hash is the first 16 hexadecimal characters of the PNG’s SHA-256 digest, so unchanged images keep the same URL. The URLs you share stay the same.

Edit `scripts/cards.js` for layout changes. Restart the dev server after changing build scripts.

## Deployment

Before switching away from the old root HTML site, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions** and verify the custom domain is `tyler.dev`. The Pages workflow tests and builds on main, then deploys only `_site/`. The repository root is no longer a deployable site. Verify the live article and feed before recording the publication date and URL in Obsidian.
