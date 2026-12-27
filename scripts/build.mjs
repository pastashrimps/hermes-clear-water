import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createPlugin } from "../src/plugin.mjs";
import { lakeEngine } from "../src/renderer.mjs";
import { lakeBatch } from "../src/compositor.mjs";
import { ambientDriver } from "../src/clock.mjs";

// The host loads one ESM file. Serialize the same self-contained functions
// used by the worker so the distribution needs no imports or asset URLs.
const dist = new URL("../dist/", import.meta.url);
const css = readFileSync(new URL("../src/glass.css", import.meta.url), "utf8");
const body = ':root[data-shell="portal"] body:has(> #hermes-clear-water[data-ready])';
const shell = body + " [data-contrib-shell]";
const selectors = { BODY: body, SHELL: shell, LIGHT: shell.replace(":root", ":root:not(.dark)") };
const glass = css.replace(/\b(BODY|SHELL|LIGHT)\b/g, (key) => selectors[key]);
const bundle = [
  "// Clear Water for Hermes Desktop",
  "const glassStyle = " + JSON.stringify(glass) + ";",
  lakeBatch,
  lakeEngine,
  ambientDriver,
  createPlugin,
  "export default createPlugin({glassStyle, lakeBatch, lakeEngine, ambientDriver});",
  "",
].join("\n");
const digest = createHash("sha256").update(bundle).digest("hex");
mkdirSync(dist, { recursive: true });
writeFileSync(new URL("plugin.js", dist), bundle);
writeFileSync(new URL("SHA256SUMS", dist), digest + "  plugin.js\n");
console.log("Built dist/plugin.js", Buffer.byteLength(bundle), "bytes");
