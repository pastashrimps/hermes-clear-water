# Verify a change

The automated checks cover the animation clock, plugin registration and disposal, packaging, input isolation and PNG metadata. They simulate the host. Use Hermes Desktop to check the actual artwork and interactions.

## Desktop checklist

Use a disposable Hermes profile with a mock provider, an empty workspace and no personal credentials. Keep local profiles and logs outside this repository.

1. Start in Portal with Clear Water off. Open a synthetic chat, scroll midway, type a draft and select a few characters. Capture a baseline.
2. Enable the built file. Confirm that focus, draft, selection, click targets and scroll position survive. Look for one lake and one glass panel around consecutive work rows.
3. Expand and collapse thoughts, code and commands. Check the Copy button and exit badge at wide and narrow widths. Open a side pane and confirm the moon stays in the chat.
4. Watch the scene without input. Move the pointer, click, type and scroll. The rain and reflections should continue without ripples or flashes from input.
5. Blur, minimize and restore the window. Verify pause and resume. Check a still frame with Reduce Motion, and the native interface with forced colors. Repeat with WebGL disabled to exercise Canvas 2D.
6. Toggle off during startup, then enable and disable again. Verify the baseline, inspect for leftover workers or plugin nodes and check that a theme changed while enabled remains selected after disabling.

## Before publishing

- Review the staged diff, commit identity, filenames, packaged JavaScript and release notes for secrets and machine details. Use a GitHub noreply address.
- Review every screenshot at full size, including the sidebar, status bar and tool output. Use PNGs with only image data and required structural chunks. Never capture a real chat.
- From a clean checkout of the intended commit, run `node scripts/build.mjs && node --test`. Compare the resulting digest with the desktop-tested build. Record the tested Hermes version and check CI.
- Verify repository visibility. Tag the tested commit with a new semantic version. Attach only `plugin.js` and `SHA256SUMS` from `dist/`. Download both from the release and run `shasum -a 256 -c SHA256SUMS` in the download folder.
- To roll back, turn the plugin off and install the previous verified file. Publish fixes under a new tag so older checksums stay meaningful.
