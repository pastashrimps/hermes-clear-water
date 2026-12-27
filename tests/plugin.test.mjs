import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

// Simulate only the host surface used before the first paint. A running
// renderer is unnecessary to exercise enable, interruption and disposal.
test("Portal owns a single disposable layer and respects forced colors", async () => {
  const file = readFileSync(new URL("../dist/plugin.js", import.meta.url));
  const { default: plugin } = await import(
    "data:text/javascript;base64," + file.toString("base64")
  );
  const nodes = new Set(),
    frames = new Set();
  const contrast = new EventTarget();
  const root = { dataset: { shell: "classic" }, hasAttribute: () => false };
  let notify,
    destroyed = false,
    dispose,
    workers = 0;
  const container = { append: (node) => nodes.add(node) };
  const document = Object.assign(new EventTarget(), {
    head: container,
    body: container,
    documentElement: root,
    readyState: "complete",
    hasFocus: () => true,
    createElement: () => ({
      dataset: {},
      isConnected: true,
      append() {},
      setAttribute() {},
      replaceChildren() {},
      remove() {
        nodes.delete(this);
      },
      transferControlToOffscreen() {
        return {};
      },
    }),
  });
  Object.assign(globalThis, {
    document,
    window: new EventTarget(),
    location: { search: "?win=main" },
    matchMedia: (query) => (query.includes("forced-colors") ? contrast : new EventTarget()),
    getComputedStyle: () => ({ getPropertyValue: () => "available" }),
    MutationObserver: class {
      constructor(fn) {
        notify = fn;
      }
      observe() {}
      disconnect() {
        destroyed = true;
      }
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    OffscreenCanvas: class {},
    Worker: class {
      constructor() {
        workers++;
      }
      postMessage() {}
      terminate() {
        workers--;
      }
    },
    requestAnimationFrame(fn) {
      frames.add(fn);
      return fn;
    },
    cancelAnimationFrame(fn) {
      frames.delete(fn);
    },
  });
  const state = () => [nodes.size, workers, frames.size];
  plugin.register({ onDispose: (fn) => (dispose = fn) });
  assert.deepEqual(state(), [0, 0, 0]);
  root.dataset.shell = "portal";
  const change = () => notify([{ attributeName: "data-shell" }]);
  change();
  change();
  assert.deepEqual(state(), [2, 1, 1]);
  assert.deepEqual(
    [...nodes].map((n) => n.id),
    ["hermes-clear-water-material", "hermes-clear-water"],
  );
  contrast.matches = true;
  contrast.dispatchEvent(new Event("change"));
  assert.deepEqual(state(), [0, 0, 0]);
  contrast.matches = false;
  contrast.dispatchEvent(new Event("change"));
  assert.deepEqual(state(), [2, 1, 1]);
  dispose();
  dispose();
  change();
  assert.ok(destroyed);
  assert.deepEqual(state(), [0, 0, 0]);
});
