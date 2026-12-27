import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url));
const bytes = read("dist/plugin.js");
const source = bytes.toString("utf8");
const { default: plugin } = await import("data:text/javascript;base64," + bytes.toString("base64"));

test("the distribution loads without Hermes and matches its checksum", () => {
  assert.equal(plugin.id, "clear-water");
  assert.equal(plugin.defaultEnabled, true);
  assert.equal(plugin.register({}), undefined);
  const hash = createHash("sha256").update(bytes).digest("hex");
  assert.equal(read("dist/SHA256SUMS").toString(), hash + "  plugin.js\n");
});

test("the shipped file has no imports, storage, network or input hooks", () => {
  assert.doesNotMatch(
    source,
    /\b(?:import|fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|electron|hermesDesktop|process|require|eval|innerHTML|outerHTML|setInterval)\b/,
  );
  assert.doesNotMatch(
    source,
    /["'](?:pointer\w+|mouse\w+|click|wheel|scroll|key\w+|input|touch\w+)["']/,
  );
  assert.doesNotMatch(source, /\b(?:BODY|SHELL|LIGHT)\b/);
  assert.ok(source.includes("body:has(> #hermes-clear-water[data-ready])"));
});

test("screenshots have no extra PNG metadata or trailing bytes", () => {
  const dir = new URL("../docs/images/", import.meta.url);
  const files = readdirSync(dir);
  assert.ok(files.length);
  for (const file of files) {
    const png = read("docs/images/" + file);
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    let offset = 8;
    const chunks = [];
    while (offset < png.length) {
      const kind = png.toString("ascii", offset + 4, offset + 8);
      chunks.push(kind);
      offset += 12 + png.readUInt32BE(offset);
    }
    assert.equal(offset, png.length);
    assert.match(chunks.join(""), /^IHDR(?:IDAT)+IEND$/, file);
  }
});
