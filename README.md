# Clear Water

A moonlit ASCII lake for Hermes Desktop. The sky, rain and reflections move quietly behind translucent panels. Your cursor and scroll wheel leave the water alone.

![Clear Water with the chat sidebar open, a moonlit lake and an expanded thought](docs/images/chat.png)

## Install

Tested on macOS with the **Portal** layout in Hermes Desktop **1.1.1+315**. Classic keeps its usual appearance. This is an independent desktop plugin.

1. Download **plugin.js** and **SHA256SUMS** from the [latest release](https://github.com/pastashrimps/hermes-clear-water/releases/latest). Keep both files in the same folder.
2. In that folder, run `shasum -a 256 -c SHA256SUMS`. Continue only if the check passes.
3. Create `~/.hermes/desktop-plugins/clear-water/` and put **plugin.js** inside it. If you use a custom Hermes home, use its `desktop-plugins` folder.
4. Open **Hermes Market → Plugins → Clear Water**. It defaults to on. If the plugin is missing, reopen Hermes Desktop and check the folder name.

To update, turn the plugin off, replace the file with a verified version, then turn it on. To uninstall, turn it off and remove only the `clear-water` plugin folder. No changes to Hermes core are required.

## Follow a turn

Your messages and draft appear in peach. The model replies in ice blue. A gold **Worked** heading groups lavender **Thought** rows and mint tool calls. Open any row to inspect details, or collapse the group to read the answer.

![One glass work panel with fine dividers and an inset code sample](docs/images/work-panel.png)

<details>
<summary>See an expanded command in a narrow window</summary>

![Narrow chat with a terminal command, its output and the reply](docs/images/tool-call.png)

</details>

All examples use a scripted conversation in an isolated profile.

## Motion and privacy

- The scene targets 60 frames per second on the GPU or 30 in the software fallback. It pauses when hidden, minimized or unfocused. Reduce Motion holds a still frame. Forced colors restore the native interface.
- The plugin measures pane geometry to line up the glass and moon. It reads no chat text or keystrokes, stores no preferences and makes no network requests.
- Hermes owns the switch. Disabling Clear Water removes the drawing layer, styles, listeners and worker. The current Hermes theme stays selected.

Portal updates can change its markup and styling. Hermes may flag the stylesheet for using app selectors. If the layout looks wrong, disable the plugin and report the Hermes version and affected panel with a synthetic example.

## Develop

Use Node.js 24. No dependency installation or Hermes checkout is needed to build and run the automated tests.

```sh
node scripts/build.mjs
node --test
```

The build writes `dist/plugin.js` and `dist/SHA256SUMS` without installing anything. See the [source map for contributors](AGENTS.md) and [verification guide](docs/verification.md).
