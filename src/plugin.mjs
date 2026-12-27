// Hermes owns the toggle. Do not touch the DOM until register runs.
export function createPlugin({ glassStyle, lakeBatch, lakeEngine, ambientDriver }) {
  function renderWorker() {
    let receive;
    const fail = () => self.postMessage("fallback");
    self.onmessage = ({ data }) => {
      try {
        if (data.canvas) {
          receive = ambientDriver(
            lakeEngine(lakeBatch).lakePainter(data.canvas),
            (engine) => self.postMessage(engine),
            fail,
          );
          self.postMessage("ready");
        } else receive(data);
      } catch {
        fail();
      }
    };
  }

  function createScene() {
    let dead = false,
      frame = 0,
      settle = 0,
      watchdog = 0;
    let lastLayout = "";
    let worker = null,
      url = "",
      painter = null,
      mode = "starting";
    let width = 0,
      height = 0,
      scale = 1,
      boxes = [],
      moonAt = 0;
    let current = false,
      focused = document.hasFocus();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    const listeners = new AbortController();
    const listen = (on, name, fn) =>
      on.addEventListener(name, fn, { passive: true, signal: listeners.signal });
    const layer = document.createElement("div");
    layer.id = "hermes-clear-water";
    layer.setAttribute("aria-hidden", "true");
    layer.setAttribute("inert", "");
    const style = document.createElement("style");
    style.id = "hermes-clear-water-material";
    style.textContent = glassStyle;
    let canvas = document.createElement("canvas");
    layer.append(canvas);
    // Invisible CSS anchor boxes track panel geometry. We read only our own
    // elements. There are no app-node edits, transcript walks or DOM polling.
    const probes = ["rail", "sidebar", "composer", "new", "header", "view"].map((name) => {
      const element = document.createElement("i");
      element.dataset.lens = name;
      layer.append(element);
      return element;
    });
    const view = probes.at(-1);
    const sizes = new ResizeObserver((changes) => {
      // Stretch the most recent frame while the window is in flight. Rebuild
      // the textures once the drag settles, never at the mouse sampling rate.
      if (width && (changes.some((r) => r.target === layer || r.target === view) || settle))
        resize();
      else invalidate();
    });
    const frameVisible = () =>
      !dead &&
      !document.hidden &&
      layer.isConnected &&
      !root.hasAttribute("data-renderer-animations-paused");

    function releaseURL() {
      if (url) URL.revokeObjectURL(url);
      url = "";
    }
    function closeWorker() {
      clearTimeout(watchdog);
      if (worker) {
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        worker.terminate();
      }
      worker = null;
      releaseURL();
    }
    function stop() {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      frame = settle = 0;
      lastLayout = "";
      if (painter) painter({ sleep: true });
      if (!dead && worker) worker.postMessage({ sleep: true });
    }
    function dispose() {
      if (dead) return;
      dead = true;
      listeners.abort();
      sizes.disconnect();
      stop();
      closeWorker();
      // Remove the whole sheet in one step. The underlying appearance may
      // have changed while we were enabled, so never restore an old snapshot.
      style.remove();
      layer.remove();
      if (painter) canvas.width = canvas.height = 1;
      painter = null;
      boxes.length = 0;
      layer.replaceChildren();
    }
    function drawn(engine) {
      if (dead) return;
      clearTimeout(watchdog);
      if (mode !== engine) {
        mode = engine;
        layer.dataset.engine = engine;
      }
      if (!current) {
        current = true;
        layer.dataset.ready = "";
        invalidate();
      }
    }
    function use2D() {
      if (dead || painter) return;
      closeWorker();
      const next = document.createElement("canvas");
      canvas.replaceWith(next);
      canvas = next;
      try {
        lastLayout = "";
        painter = ambientDriver(lakeEngine(lakeBatch).lakePainter(canvas), drawn, dispose);
        mode = "software";
        invalidate();
      } catch {
        dispose();
      }
    }
    function send(packet) {
      if (!frameVisible()) return;
      if (painter) {
        try {
          painter(packet);
        } catch {
          dispose();
        }
      } else if (worker) {
        try {
          worker.postMessage(packet);
        } catch {
          use2D();
        }
      }
    }
    function boot() {
      if (
        !canvas.transferControlToOffscreen ||
        typeof Worker === "undefined" ||
        typeof OffscreenCanvas === "undefined"
      ) {
        use2D();
        return;
      }
      try {
        // The source is local, self-contained, and has no host or network API.
        const code =
          lakeBatch.toString() +
          "\n" +
          lakeEngine.toString() +
          "\n" +
          ambientDriver.toString() +
          "\n(" +
          renderWorker.toString() +
          ")();";
        url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
        const owned = (worker = new Worker(url, { name: "Clear Water" }));
        owned.onmessage = ({ data }) => {
          if (dead || owned !== worker) return;
          if (data === "fallback") {
            use2D();
            return;
          }
          if (data === "ready") releaseURL();
          else drawn(data);
        };
        owned.onerror = (event) => {
          if (owned !== worker || dead) return;
          event.preventDefault();
          use2D();
        };
        owned.onmessageerror = () => {
          if (owned === worker && !dead) use2D();
        };
        const handle = canvas.transferControlToOffscreen();
        owned.postMessage({ canvas: handle }, [handle]);
        watchdog = setTimeout(() => {
          if (owned === worker && !dead && !current && frameVisible()) use2D();
        }, 4500);
      } catch {
        use2D();
      }
    }
    function invalidate() {
      if (dead) return;
      if (!frame && frameVisible()) frame = requestAnimationFrame(tick);
    }
    function measure() {
      const w = layer.clientWidth,
        h = layer.clientHeight;
      if (w < 16 || h < 16) return false;
      if (!settle || !width) {
        // Frame the moon and reflection in the visible workspace if a second
        // pane covers the right side. Keep the full-width shoreline continuous.
        const r = view.getBoundingClientRect();
        const margin = Math.min(0.154 * r.right, 0.28 * r.width);
        moonAt =
          r.width >= 160 && r.right < w - 32 && r.left >= 0 ? Math.round(r.right - margin) : 0;
      }
      width = w;
      height = h;
      scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(3100000 / (width * height)));
      const radii = [20, 23, 22, 14, 14];
      boxes = [];
      for (let i = 0; i < radii.length; i++) {
        const r = probes[i].getBoundingClientRect();
        if (
          r.width < 8 ||
          r.height < 8 ||
          r.x >= width ||
          r.y >= height ||
          r.right <= 0 ||
          r.bottom <= 0
        )
          continue;
        const radius = Math.min(r.width / 2, r.height / 2, radii[i]);
        const b = [r.x, r.y, r.width, r.height, radius];
        boxes.push(b);
      }
      return true;
    }
    function tick() {
      frame = 0;
      if (!frameVisible() || !measure()) return;
      const moving = current && focused && !reduced.matches;
      const layout = JSON.stringify([width, height, scale, moonAt, boxes, moving]);
      if (layout === lastLayout) return;
      lastLayout = layout;
      send({ width, height, scale, moonAt, reflection: true, rects: boxes, power: 1, moving });
    }
    function visibility(event) {
      focused =
        event?.type === "focus" ? true : event?.type === "blur" ? false : document.hasFocus();
      stop();
      if (frameVisible() && (!current || focused || reduced.matches)) invalidate();
    }
    function resize() {
      clearTimeout(settle);
      settle = setTimeout(() => {
        settle = 0;
        invalidate();
      }, 95);
    }
    function start() {
      try {
        document.head.append(style);
        document.body.append(layer);
        sizes.observe(layer);
        for (const el of probes) sizes.observe(el);
        listen(window, "resize", resize);
        listen(window, "transitionend", (event) => {
          if (
            /^(width|height|flex-basis|grid-template-columns|inline-size)$/.test(event.propertyName)
          )
            resize();
        });
        listen(document, "visibilitychange", visibility);
        listen(window, "focus", visibility);
        listen(window, "blur", visibility);
        listen(reduced, "change", visibility);
        boot();
        invalidate();
      } catch {
        dispose();
      }
    }
    return { start, dispose, visibility, invalidate };
  }

  return {
    id: "clear-water",
    name: "Clear Water",
    description: "Moonlit ASCII glass with gentle ambient motion and color-coded chat.",
    defaultEnabled: true,
    register(ctx) {
      if (typeof document === "undefined" || !document.body || !document.head) return;
      const win = new URLSearchParams(location.search).get("win");
      if (win && win !== "main" && win !== "secondary") return;
      const root = document.documentElement;
      const contrast = matchMedia("(forced-colors: active)");
      let scene = null,
        disposed = false;
      const observer = new MutationObserver((changes) => {
        if (disposed) return;
        if (!scene || changes.some((c) => c.attributeName === "data-shell")) reconcile();
        else if (changes.some((c) => c.attributeName === "data-renderer-animations-paused"))
          scene?.visibility();
        else scene?.invalidate();
      });
      function reconcile() {
        if (disposed) return;
        const portal = root.dataset.shell === "portal" && !contrast.matches;
        if (!portal) {
          scene?.dispose();
          scene = null;
          return;
        }
        if (scene) {
          scene.invalidate();
          return;
        }
        // Unknown shell revisions fall back to the normal Hermes appearance.
        const colors = getComputedStyle(root);
        if (
          ["--artwork-paint", "--portal-sidebar-panel-background", "--portal-composer-fill"].some(
            (name) => !colors.getPropertyValue(name).trim(),
          )
        )
          return;
        scene = createScene();
        scene.start();
      }
      ctx.onDispose(() => {
        disposed = true;
        observer.disconnect();
        contrast.removeEventListener("change", reconcile);
        window.removeEventListener("load", reconcile);
        scene?.dispose();
        scene = null;
      });
      observer.observe(root, {
        attributes: true,
        attributeFilter: [
          "data-shell",
          "data-sessions-docked",
          "data-global-nav-collapsed",
          "data-route-covered",
          "data-renderer-animations-paused",
          "data-hermes-mode",
          "data-hermes-glass-scope",
        ],
      });
      contrast.addEventListener("change", reconcile);
      if (document.readyState !== "complete")
        window.addEventListener("load", reconcile, { once: true });
      reconcile();
    },
  };
}
