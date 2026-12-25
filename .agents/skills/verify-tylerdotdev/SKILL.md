---
name: verify-tylerdotdev
description: Verify tyler.dev in a browser and against generated files. Use when checking layout, article previews, series navigation, social cards, publication or a GitHub Pages deployment.
---

Choose the reader action affected by the change. Record the starting URL, action, visible result and an independent check of the same item. Report preview, production build and live results separately.

From the repository root use the [README](../../../README.md#run-locally) for Node 24 and dependency setup. Run `npm test` for generation changes. [Site tests](../../../test/site.test.js) build fixtures and inspect files. They bypass the running watcher, browser controls and deployed site.

## Draft freshness and isolation

With dependencies installed, Bash 4+, curl and a browser, run in an interactive terminal (TTY).

```sh
bash .agents/skills/verify-tylerdotdev/preview.sh
```

The helper copies current site inputs into scratch space, shares installed dependencies, imports a synthetic article and starts the project's dev server on loopback. It leaves existing drafts, servers and build directories alone.

1. Wait for the first prompt. It confirms the server responds with this run's unique slug, revision and noindex metadata. Open the printed homepage, click **All writing**, then the matching **Draft** entry. Check the article URL, heading and visible body for the slug and “revision one”.
2. Send Enter to the helper. After the second prompt, reload the same article. Verify “revision two” replaced “revision one”. A correct title alone can hide a stale body.
3. Send Enter again. Require a successful production build and absence of the slug from generated paths, HTML, feed and sitemap. The helper stops its server and removes scratch files on exit. Use Ctrl-C if a step fails.
4. Save screenshots or a short browser transcript in the printed evidence directory alongside `run.txt`, imported Markdown, HTTP responses and logs. Verify the evidence remains after cleanup. The helper cannot confirm browser actions.

If loopback binding or test subprocesses are denied, use an approved local execution context. For a timeout inspect `server.log` and compare the saved draft with the HTTP body. A restart can diagnose stale build scripts. Require a fresh run without restarting between imports to confirm watcher behavior.

## Other checks

- **Layout** — Use the helper's first pause for an isolated preview. At desktop and 320px widths, activate the changed control, check focus and inspect clipping, especially Mermaid labels. Capture both views. Restore the viewport and interrupt the helper when finished.
- **Series** — Follow the archive article to its series, open a part and exercise available previous/next links. Compare destinations with generated canonicals, sitemap and RSS links. Preserve existing RSS IDs when URLs change.
- **Cards** — Inspect the rendered PNG and compare the page's Open Graph and Twitter image references with the intended asset. Fetch the image path from the tested origin. Preview metadata can point to production. Compare served bytes with the corresponding local output (the helper prints the scratch path for inspecting `_preview/` during a pause). Restart after build-script changes.
- **Publication** — Follow [Prepare a release](../../../README.md#prepare-a-release) in an isolated copy for rehearsals. Check the public diff, date, archive, feed and sitemap. Exercise withdrawal when changing filtering. Keep private notes outside public inputs.
- **Live** — For an authorized release, match the successful Pages run to the intended commit. Compare changed public URLs and assets with that commit's build and follow the affected links on tyler.dev. Retry briefly for propagation. Report remaining mismatches before recording publication in the vault. Verification alone grants no permission to push or publish.
