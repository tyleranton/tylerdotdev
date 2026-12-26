---
name: verify-tylerdotdev
description: Verify tyler.dev in a browser and against generated files. Use when comparing layouts or embed cards, testing draft freshness or series navigation, or checking publication and GitHub Pages deployments.
---

From the repository root, follow the [README](../../../README.md#run-locally) for Node 24 and dependencies. Run `npm test` for generation changes. The [fixture tests](../../../test/site.test.js) bypass browser controls, the watcher and deployment.

Choose the reader action affected by the change. Report the route, action, visible result and independent evidence. Distinguish isolated production builds, draft previews and the live site.

## Layout and social cards

Use [visual.mjs](visual.mjs) with Chromium on PATH as `chromium` or set `CHROMIUM` to its executable path. It builds the current working files in scratch space without drafts, serves only that output on loopback and closes the browser and server on completion.

Pass the affected paths with trailing slashes. For a reader journey, use `--follow` to click the first visible link to each subsequent path. Without it, each route opens directly.

```sh
node .agents/skills/verify-tylerdotdev/visual.mjs --follow / /writing/
```

For a comparison, run once before editing. After editing, replay the same routes and actions using the first run’s printed evidence directory.

```sh
node .agents/skills/verify-tylerdotdev/visual.mjs --compare /tmp/tyler-visual-EXAMPLE
```

- **Evidence** — Require `Verified` and inspect the numbered screenshots in route order at 1280px and 320px. Check typography, clipping, wrapping and adjacent elements. Open `compare.html` for paired views and use the original PNGs for fine details. The helper compares browser HTML and linked CSS with the fresh build. A mismatch invalidates the run.
- **Interactions** — For hover, keyboard focus or other states, exercise the actual controls separately at both widths. Check the affected state and one that should stay unchanged. Use the draft helper below for a running local server if needed. Restore the viewport and stop the helper when finished.
- **Cards** — Inspect both the full PNG and the 400px embed mock. Check title, description, legibility and spacing. The mock approximates a client. `run.json` records the metadata and image URLs. Check [which pages share a card](../../../README.md#link-previews) and compare hashes for changed and unaffected images.

## Draft freshness and isolation

Use this for watcher or draft isolation checks. It adds a synthetic post, so the homepage and archive can differ from production. Run in a TTY with Bash 4+, curl and a browser.

```sh
bash .agents/skills/verify-tylerdotdev/preview.sh
```

The helper starts the project’s dev server on loopback in a scratch copy. Existing drafts, servers and build directories stay untouched. For draft cards, resolve both image tags against the local origin and compare the response with the PNG under the printed scratch `_preview/` path.

1. Wait for the first prompt. It confirms the server responds with this run's unique slug, revision and noindex metadata. Open the printed homepage, click **All writing**, then the matching **Draft** entry. Check the article URL, heading and visible body for the slug and “revision one”.
2. Send Enter to the helper. After the second prompt, reload the same article. Verify “revision two” replaced “revision one”. A correct title alone can hide a stale body.
3. Send Enter again. Require a successful production build and absence of the slug from generated paths, HTML, feed and sitemap. The helper stops its server and removes scratch files on exit. Use Ctrl-C if a step fails.
4. Save screenshots or a short browser transcript in the printed evidence directory alongside `run.txt`, imported Markdown, HTTP responses and logs. Verify the evidence remains after cleanup. The helper cannot confirm browser actions.

If loopback binding or test subprocesses are denied, use an approved local execution context. For a timeout inspect `server.log` and compare the saved draft with the HTTP body. A restart can diagnose stale build scripts. Require a fresh run without restarting between imports to confirm watcher behavior.

## Other checks

- **Series** — Follow the archive article to its series, open a part and exercise available previous/next links. Compare destinations with generated canonicals, sitemap and RSS links. Preserve existing RSS IDs when URLs change.
- **Publication** — Follow [Prepare a release](../../../README.md#prepare-a-release) in an isolated copy for rehearsals. Check the public diff, date, archive, feed and sitemap. Exercise withdrawal when changing filtering. Keep private notes outside public inputs.
- **Live** — For an authorized release, match the successful Pages run to the intended commit. Compare changed public URLs and assets with that commit's build and follow the affected links on tyler.dev. Retry briefly for propagation. Report remaining mismatches before recording publication in the vault. Verification alone grants no permission to push or publish.
