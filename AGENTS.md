# Working on Clear Water

Run `node scripts/build.mjs && node --test` from the repository root with Node.js 24. Tests exercise the generated file, so rebuild after edits. Never edit or commit `dist/`.

## Find the owning module

| Change | Start here |
| --- | --- |
| Shell compatibility, panel measurement, worker lifetime, teardown | `src/plugin.mjs` |
| Chat accents, selectors, glass, panel anchors | `src/glass.css` |
| Frame pacing, sleep, reduced motion | `src/clock.mjs` |
| Terrain, stars, lake, rain, Canvas 2D fallback | `src/renderer.mjs` |
| WebGL textures, shaders and drawing batches | `src/compositor.mjs` |
| CSS scope expansion and single-file packaging | `scripts/build.mjs` |

## Boundaries

- Keep DOM and Hermes access in the plugin adapter. Send only geometry and motion state to the painter. Keep each frame independent of chat contents, typing and pointer input.
- The build serializes functions into one ES module. The worker serializes the renderer again. An import captured from a module's outer scope will be missing there. Pass dependencies explicitly and test the assembled file.
- In CSS, `BODY`, `SHELL` and `LIGHT` scope the host rules to a ready scene. Keep plugin-owned elements under `#hermes-clear-water`. Avoid rewriting native nodes or saving snapshots of user preferences.
- Each resource acquired on enable needs a matching release on disable, including during startup. Preserve the latest host theme, draft, scroll and focus.

For a fix, reproduce the failure and add a regression check at the relevant boundary. Use the [desktop checklist](docs/verification.md) for rendering changes. Report what ran, what you observed and anything unverified. Use synthetic data for all shared evidence.
