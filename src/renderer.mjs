// This factory runs both in the worker and on the main thread. Keep all
// painter dependencies here or pass them explicitly at the worker boundary.
export function lakeEngine(lakeBatch) {
  // The scene lives behind the workspaces. Cache the typeset ridges and groves,
  // then sample that same sky in short, displaced scan lines for the water.
  const { sin, cos, PI, abs, floor, round, min, max } = Math;
  const clamp = (v, lo = 0, hi = 1) => min(hi, max(lo, v));
  function random(seed) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  function surface(w, h, ratio) {
    const c =
      typeof document === "undefined"
        ? new OffscreenCanvas(1, 1)
        : document.createElement("canvas");
    c.width = max(1, round(w * ratio));
    c.height = max(1, round(h * ratio));
    const ctx = c.getContext("2d");
    ctx.scale(ratio, ratio);
    return ctx;
  }
  function glow(ctx, x, y, size, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(x - size, y - size, size * 2, size * 2);
  }
  function type(ctx, size) {
    ctx.font = size + "px Menlo, Consolas, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
  }

  // A seeded grove. Tiny overlapping fans of slash, comma and asterisk glyphs
  // catch the light on the side facing the moon.
  function pine(ctx, rng, x, foot, height, size, shades, facing) {
    const rows = max(4, round(height / size));
    const spread = 0.17 + rng() * 0.14;
    const lean = (rng() - 0.5) * 0.13;
    type(ctx, size * 1.26);
    for (let j = rows; j >= 0; j--) {
      const y = foot - (rows - j) * size;
      const mid = x + lean * (rows - j) * size;
      const f = j / rows;
      const reach = (1 - (j % 3) * 0.16) * j * spread * 1.8;
      ctx.fillStyle = shades[0];
      ctx.fillRect(mid - size * 0.36, y - size * 0.56, size * 0.72, size * 1.16);
      ctx.fillStyle = shades[1];
      ctx.fillText(j === 0 ? "^" : "|", mid, y);
      if (f > 0.9) continue;
      for (const sign of [-1, 1]) {
        const length = reach * (0.74 + 0.51 * rng());
        for (let i = 0; i < length; i++) {
          if (i > 1 && rng() < 0.12) continue;
          const px = mid + sign * i * size * 0.58;
          const py = y + size * (i * 0.31 + 0.34 * rng());
          const lit = (i / length) * 0.56 + (sign === facing ? 0.25 : 0) + rng() * 0.52 - f * 0.24;
          ctx.fillStyle = shades[0];
          ctx.fillRect(px - size * 0.34, py - size * 0.49, size * 0.68, size * 1.15);
          ctx.fillStyle = shades[clamp(floor(lit * 3.5), 1, shades.length - 1)];
          const marks = sign === 1 ? "\x5c*+x;,\x5cv" : "/*+x;,/v";
          ctx.fillText(marks[floor(rng() * marks.length)], px, py);
        }
      }
    }
  }

  function* terrain(w, h, depth, unit, moon, ctx) {
    const rng = random(2026 + depth * 11);
    const size = unit * (depth === 0 ? 0.76 : depth === 1 ? 0.74 : 1);
    const step = size * 0.64;
    const back = ["#14182b", "#262c46", "#43546e", "#758299"];
    const middle = ["#0b1825", "#224452", "#457277", "#79b4aa", "#d0fbe1"];
    const near = ["#060d17", "#22424a", "#4e8373", "#8acfb0", "#d8f3cf"];
    const shades = [back, middle, near][depth];
    type(ctx, size);
    for (let x = 0; x <= w + 96; x += step) {
      yield;
      const t = (x - 48) / w;
      const edge = abs(t - 0.51) * 2;
      const phase = t * 17 + depth * 2;
      const gap = clamp(abs(t - moon) * 6);
      let rise = 0;
      if (depth === 0) {
        // Uneven mountain faces, with the highest ridge well away from the moon.
        rise =
          0.045 +
          gap *
            (0.12 +
              0.2 * abs(sin(phase * 0.71)) +
              0.15 * sin(phase * 1.54) +
              0.05 * sin(phase * 4.7) +
              0.025 * cos(phase * 12) +
              0.04 * rng());
      } else {
        rise =
          (depth === 1 ? 0.045 : -0.22) +
          edge ** 2 * 0.29 +
          0.043 * sin(phase * 1.8) +
          0.03 * sin(phase * 4.2) +
          rng() * 0.025;
      }
      const y0 = round(((1 - rise) * h) / size) * size;
      ctx.fillStyle = shades[0];
      ctx.fillRect(x - step / 2, y0, step + 1, h + 4 - y0);
      for (let y = y0; y < h; y += size) {
        const ridge = abs(sin(x / (4 * size) + (y / size) * 0.57 + sin(x / (size * 1.6))));
        const light = clamp((1 - ((y - y0) / h) * 3.6) * 0.6 + rng() * 0.34 + ridge * 0.35 - 0.27);
        ctx.fillStyle = shades[round(light * 3)];
        const chars = y === y0 ? "^:,*+." : "/\x5c'x:.=%+~";
        ctx.fillText(chars[floor(rng() * chars.length)], x, y + size * 0.35);
      }
    }
    if (depth !== 0) {
      const count = floor((w / unit) * (depth === 1 ? 0.82 : 0.21));
      const trees = [];
      for (let i = 0; i < count; i++) {
        const x = rng() * (w + 96),
          t = (x - 48) / w;
        const edge = abs(t - 0.52) * 2;
        const cover = clamp((abs(t - moon) - 0.075) * 5.1);
        const hill = 0.73 + 0.2 * sin(41 * t) + 0.11 * cos(58 * t);
        let ht =
          depth === 1
            ? (0.1 + 0.28 * rng() + 0.38 * edge ** 2) * cover
            : (0.15 + 0.86 * rng()) * clamp((edge - 0.4) * 2.4);
        if (depth === 2) ht *= clamp((abs(t - moon) - 0.058) * 7.8);
        ht *= hill * (depth === 2 ? 1.25 : 1.07);
        if (ht < 0.08 || (depth === 2 && edge < 0.58)) continue;
        trees.push([x, h * (1 - rng() * 0.065), ht * h]);
      }
      trees.sort((a, b) => a[2] - b[2]);
      for (const [x, y, ht] of trees) {
        yield;
        pine(ctx, rng, x, y, ht, min(size, ht / 5), shades, x < moon * w ? 1 : -1);
      }
    }
    return ctx.canvas;
  }

  function lunarDisc(r, dpr, unit) {
    const ctx = surface(r * 4, r * 4, dpr);
    const rng = random(78),
      c = r * 2;
    glow(ctx, c, c, 2 * r, "#ffe4a670");
    const cell = min(unit, r * 0.17);
    type(ctx, cell * 1.25);
    for (let y = -r; y <= r; y += cell) {
      for (let x = -r; x <= r; x += cell * 0.69) {
        if (Math.hypot(x, y) > r) continue;
        const shade = sin((x / cell) * 0.74 + cos(y / cell)) * cos((y / cell) * 1.34) + rng();
        ctx.fillStyle = shade < -0.11 ? "#9b918864" : "#ffedb489";
        ctx.fillRect(c + x - cell * 0.36, c + y - cell * 0.5, cell * 0.74, cell);
        ctx.fillStyle = shade < -0.11 ? "#d4c8aa" : "#fffbda";
        ctx.fillText("@8%#MB"[floor(rng() * 6)], c + x, c + y);
      }
    }
    return ctx.canvas;
  }

  // The worker receives only viewport and animation inputs. No DOM, model or
  // prompt data goes through this path. The same code works inline on older WebKit.
  function lakePainter(canvas) {
    const batch = typeof document === "undefined" && lakeBatch(canvas);
    const rain = makeRain(batch || null);
    const sky = batch ? canvas : surface(1, 1, 1).canvas;
    const finish = batch ? null : softGlass(canvas);
    const ctx = batch ? null : sky.getContext("2d", { alpha: false });
    if (!ctx && !batch) throw Error("No landscape drawing context");
    let mirror,
      w,
      band,
      water,
      moonX,
      moonY,
      radius,
      unit,
      ratio,
      layers,
      disc,
      stars,
      grass,
      glints,
      skyGradient;
    // The water has thousands of individually animated marks. Typeset each
    // combination once, with a transparent gutter for fractional sampling.
    const glyphs = [
      [".*+", "#f1f2de", 1.35],
      ["-_~", "#fff0b9", 1.5],
      ["-_~", "#7cc4cf", 1.5],
      ["-_~", "#b7b3e0", 1.5],
      ["~)(", "#cdf6ec", 1.5],
      ...["#acd5b4", "#9fcaa1", "#1c4148", "#3b7065"].map((color) => ["*/\x5c|", color, 1.45]),
      [".+", "#ffed9a", 1.45],
    ];
    const count = glyphs.reduce((n, [s]) => n + s.length, 0);
    let marks, cell, alpha;
    function glyph(index, x, y) {
      const side = cell / ratio;
      if (batch)
        batch.quad(
          4,
          x - side / 2,
          y - side / 2,
          side,
          side,
          alpha,
          index / count,
          0,
          1 / count,
          1,
        );
      else {
        ctx.globalAlpha = alpha;
        ctx.drawImage(marks, index * cell, 0, cell, cell, x - side / 2, y - side / 2, side, side);
      }
    }
    function strip(x, y, width, height, sx, sy, sw) {
      if (batch)
        batch.quad(5, x, y, width, height, alpha, sx / w, sy / water, sw / w, height / water);
      else {
        ctx.globalAlpha = alpha;
        ctx.drawImage(
          mirror.canvas,
          sx * ratio,
          sy * ratio,
          sw * ratio,
          height * ratio,
          x,
          y,
          width,
          height,
        );
      }
    }
    let lastMoon,
      lastReflection,
      work = null;
    function cancelWork() {
      if (!work) return;
      work.channel.port1.close();
      work.channel.port2.close();
      if (work.ctx) work.ctx.canvas.width = work.ctx.canvas.height = 1;
      batch.finishStage(work.textures, false);
      work = null;
    }
    // Yield between small groups of columns and trees. The display callback
    // keeps drawing the existing lake while the new skyline is being typeset.
    function startWork(width, height, scale, moonAt, h, moon, size) {
      const channel = new MessageChannel();
      const job = (work = { width, height, scale, moonAt, channel, textures: [], ctx: null });
      let rows;
      channel.port1.onmessage = () => {
        if (work !== job) return;
        const depth = job.textures.length;
        if (!job.ctx) {
          job.ctx = surface(width + 96, h + 4, scale);
          rows = terrain(width, h, depth, size, moon, job.ctx);
        }
        const end = performance.now() + 2.5;
        do {
          if (rows.next().done) {
            job.textures.push(batch.stage(depth, job.ctx.canvas));
            job.ctx = rows = null;
            if (depth === 2) {
              channel.port1.close();
              channel.port2.close();
              return;
            }
            break;
          }
        } while (performance.now() < end);
        channel.port2.postMessage(0);
      };
      channel.port2.postMessage(0);
    }
    function prepare(width, height, scale, reflection, moonAt, moving) {
      const sameSize =
        width === w && height === band && scale === ratio && reflection === lastReflection;
      if (sameSize && lastMoon === moonAt) {
        if (work) cancelWork();
        return;
      }
      const h = reflection ? round(height * 0.59) : height;
      const moon = moonAt ? moonAt / width : width < 675 ? 0.848 : width < 965 ? 0.856 : 0.846;
      const size = clamp(h / 17, 3.7, 8);
      if (
        work &&
        (!moving ||
          work.width !== width ||
          work.height !== height ||
          work.scale !== scale ||
          work.moonAt !== moonAt)
      )
        cancelWork();
      if (batch && moving && w && typeof MessageChannel !== "undefined") {
        if (!work) startWork(width, height, scale, moonAt, h, moon, size);
        if (work.textures.length < 3) return;
      }
      lastReflection = reflection;
      lastMoon = moonAt;
      w = width;
      band = height;
      ratio = scale;
      water = h;
      moonX = w * moon;
      moonY = water * (w < 428 ? 0.532 : 0.505);
      radius = min(w * (w < 540 ? 0.088 : 0.078), water * 0.148);
      unit = size;
      if (!sameSize) {
        if (sky.width !== round(w * ratio)) sky.width = round(w * ratio);
        if (sky.height !== round(band * ratio)) sky.height = round(band * ratio);
        ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
        mirror = !batch && reflection ? surface(w, water, ratio) : null;
      }
      // Only the tree line and ridges depend on the moon's horizontal position.
      // Keep a single temporary landscape at a time in the GPU renderer.
      if (work) {
        batch.finishStage(work.textures, true);
        work = null;
      } else {
        layers = [0, 1, 2].map((d) => {
          const ctx = surface(w + 96, water + 4, ratio);
          const rows = terrain(w, water, d, unit, moon, ctx);
          while (!rows.next().done) {} // First paint or a still image.
          if (!batch) return ctx.canvas;
          batch.atlas(d, ctx.canvas);
          return null;
        });
      }
      if (sameSize) return;
      disc = lunarDisc(radius, ratio, unit);
      if (batch) {
        batch.atlas(3, disc);
        disc = null;
      }
      if (!batch) {
        skyGradient = ctx.createLinearGradient(0, 0, 0, water);
        skyGradient.addColorStop(0, "#070c1c");
        skyGradient.addColorStop(0.52, "#1c2440");
        skyGradient.addColorStop(1, "#474362");
      }
      cell = 2 * Math.ceil(max(9, unit * 1.125) * ratio);
      const tile = surface((count * cell) / ratio, cell / ratio, ratio);
      marks = tile.canvas;
      let index = 0;
      for (const [text, color, size] of glyphs) {
        type(tile, max(7, unit * size));
        for (const char of text) {
          const x = ((index++ + 0.5) * cell) / ratio,
            y = (0.5 * cell) / ratio;
          if (color === "#ffed9a") glow(tile, x, y, 6, "#ffdf8059");
          tile.fillStyle = color;
          tile.fillText(char, x, y);
        }
      }
      if (batch) {
        batch.atlas(4, marks);
        marks = null;
        batch.setup(width, height, water);
      }
      rain.resize(w, band, ratio);
      const rng = random(271);
      // Store four doubles per mark in contiguous memory. Retain the original
      // seeded order and precision all the way to the final WebGL upload.
      function marksTable(previous, count, k) {
        const data = previous?.length === count * 4 ? previous : new Float64Array(count * 4);
        for (let j = 0; j < data.length; j += 4) {
          data[j] = rng() * w;
          data[j + 1] = k === 0 ? rng() * water : k === 1 ? rng() ** 1.35 : rng();
          data[j + 2] = k === 0 ? rng() * 7 : rng();
          data[j + 3] = k === 0 ? rng() : rng() * 6.28;
        }
        return data;
      }
      stars = marksTable(stars, min(3600, floor((w * water) / 500)), 0);
      glints = marksTable(glints, min(9200, floor((w * (band - water)) / 80)), 1);
      grass = marksTable(grass, floor((w / unit) * 4), 2);
    }

    function paint({ width, height, scale, moonAt, reflection, time, rects, power, moving }) {
      if (!batch) scale = min(1, scale, Math.sqrt(1800000 / (width * height)));
      prepare(width, height, scale, reflection, moonAt, moving);
      const cx = moonX,
        cy = moonY;
      const lake = band - water;
      const aura = radius * (3.6 + 0.12 * sin(time));
      if (batch) batch.begin(cx, cy, aura);
      else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#060c14";
        ctx.fillRect(0, water, w, lake);
        ctx.fillStyle = skyGradient;
        ctx.fillRect(0, 0, w, water);
        glow(ctx, cx, cy, aura, "#ffd8a549");
      }
      for (let j = 0; j < stars.length; j += 4) {
        const x = stars[j],
          y = stars[j + 1],
          p = stars[j + 2],
          b = stars[j + 3];
        alpha = 0.42 + 0.34 * sin(time * 0.95 + p) + 0.16 * b;
        glyph(b > 0.94 ? 2 : b > 0.84 ? 1 : 0, (x + w + time * 0.6) % w, y);
      }
      if (batch) batch.quad(3, cx - radius * 2, cy - radius * 2, radius * 4, radius * 4);
      else {
        ctx.globalAlpha = 1;
        ctx.drawImage(disc, cx - radius * 2, cy - radius * 2, radius * 4, radius * 4);
      }
      layers.forEach((layer, i) => {
        const dx = -48 + i * sin(time * 0.69);
        if (batch) batch.quad(i, dx, 0, w + 96, water + 4);
        else ctx.drawImage(layer, dx, 0, w + 96, water + 4);
      });
      if (batch) batch.reflect();
      if (!reflection) {
        if (batch) batch.flush();
        return;
      }
      if (mirror) mirror.drawImage(sky, 0, 0, sky.width, mirror.canvas.height, 0, 0, w, water);
      const rowH = max(1, round(unit * 0.44)),
        top = round(water * ratio);
      for (let i = 0; i < lake; i += rowH) {
        const v = i / lake;
        const shift = (1 + v * 7) * (sin(i * 0.77 + time * 2) + 0.65 * cos(i * 0.35 - time * 1.47));
        const src = top * clamp(1 - v * 1.08 + 0.019 * sin(i * 4 + time * 2.5));
        const reflectionAlpha = 0.68 - v * 0.42 + 0.13 * sin(i + time * 1.8);
        alpha = reflectionAlpha;
        strip(shift - 12, water + i, w + 24, rowH, 0, max(0, src / ratio - rowH), w);
      }
      if (batch) batch.quad(8, 0, water, w, lake);
      else {
        ctx.globalAlpha = 1;
        const fade = ctx.createLinearGradient(0, water, 0, band);
        fade.addColorStop(0, "#0b152530");
        fade.addColorStop(0.74, "#0c162734");
        fade.addColorStop(1, "#060c14bc");
        ctx.fillStyle = fade;
        ctx.fillRect(0, water, w, lake + 4);
      }
      for (let j = 0; j < glints.length; j += 4) {
        const x = glints[j],
          f = glints[j + 1],
          n = glints[j + 2],
          p = glints[j + 3];
        const dx = sin(p + time * 0.91) * 5;
        const light = abs(x + dx - cx) < radius * (0.46 + n) + f * 9;
        alpha = (0.28 + 0.24 * sin(p + time * 1.6)) * (light ? 1.8 : 1);
        glyph(
          (light ? 3 : n < 0.65 ? 6 : 9) + (n > 0.88 ? 2 : n < 0.48 ? 0 : 1),
          x + dx,
          water + 1 + f * lake,
        );
      }

      alpha = 1;
      for (let j = 0; j < grass.length; j += 4) {
        const x = grass[j],
          b = grass[j + 1],
          f = grass[j + 2],
          p = grass[j + 3];
        const sx = x,
          edge = abs((2 * sx) / w - 1);
        const near = clamp((edge - 0.68) * 3.3);
        const shore = water + lake * (0.12 + 0.065 * sin(sx * 0.05) + 0.79 * b);
        if (near < b || near < 0.1) continue;
        const y = shore - f * unit * 1.3;
        const breeze = sin(p + time * 1.8 + x * 0.04);
        const color = f > 0.96 ? 1 : b > 0.7 ? 2 : 3;
        glyph(
          15 + color * 4 + (f > 0.98 ? 0 : breeze > 0.23 ? 1 : breeze < -0.22 ? 2 : 3),
          sx + breeze,
          y,
        );
      }
      for (let j = 0; j < 28; j++) {
        const x = (j % 2 ? w * 0.77 : 0) + ((j * 73) % 31) * w * 0.007 + sin(j + time * 0.59) * 12;
        const y = water * (0.56 + 0.56 * abs(sin(j * 4.56))) + unit * sin(j + time);
        alpha = 0.45 + 0.43 * sin(time + j);
        glyph(j % 4 ? 31 : 32, x, y);
      }
      if (batch) {
        batch.finish(rects, power);
        rain.draw(null, time);
        batch.flush();
      } else {
        ctx.globalAlpha = 1;
        rain.draw(ctx, time);
        finish(sky, rects, ratio, power);
      }
      return batch ? "gpu" : "2d";
    }
    paint.stop = cancelWork;
    return paint;
  }

  // The Canvas 2D path uses a single cached backing store. Only resample
  // the lip of each panel. No pixel readback, tiling filter or pixel loop.
  function softGlass(destination) {
    const out = destination.getContext("2d", { alpha: false });
    if (!out) throw Error("Canvas unavailable");
    return function (source, rects, ratio, power) {
      const w = source.width,
        h = source.height;
      if (destination.width !== w || destination.height !== h) {
        destination.width = w;
        destination.height = h;
      }
      out.setTransform(1, 0, 0, 1, 0, 0);
      out.drawImage(source, 0, 0);
      if (!out.roundRect || power < 0.01 || !rects.length) return;
      out.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const [x, y, d, e, r] of rects) {
        const bezel = Math.min(9, r * 0.6);
        if (d < 2 * bezel + 4 || e < 2 * bezel + 4) continue;
        for (let j = 0; j < 3; j++) {
          const k = (bezel * j) / 3,
            edge = (bezel * (j + 1)) / 3 + 0.35;
          const offset = (0.78 - 0.31 * j) * bezel * power;
          out.save();
          out.beginPath();
          out.roundRect(x + k, y + k, d - k * 2, e - k * 2, Math.max(0.1, r - k));
          out.roundRect(x + edge, y + edge, d - edge * 2, e - edge * 2, Math.max(0.1, r - edge));
          out.clip("evenodd");
          // Draw four input strips, skipping the interior of the card.
          const s = k + offset,
            wd = d - 2 * k,
            ht = e - 2 * k,
            span = edge - k + 0.25;
          const a = (ratio * (d - 2 * s)) / wd,
            b = (ratio * (e - 2 * s)) / ht;
          if (a > 0 && b > 0) {
            const sx = (x + s) * ratio,
              sy = (y + s) * ratio,
              l = x + k,
              t = y + k;
            const band = Math.min(ht * 0.5, Math.max(span, r - k + 1));
            for (const dy of [0, ht - band])
              out.drawImage(source, sx, sy + dy * b, wd * a, band * b, l, t + dy, wd, band);
            if (ht > 2 * band)
              for (const dx of [0, wd - span])
                out.drawImage(
                  source,
                  sx + dx * a,
                  sy + band * b,
                  span * a,
                  (ht - band * 2) * b,
                  l + dx,
                  t + band,
                  span,
                  ht - band * 2,
                );
          }
          out.restore();
        }
      }
    };
  }

  function makeRain(batch) {
    const palette = ["#59bfc4", "#89e7d5", "#bda4ff", "#ffdc9b", "#b0dde8"];
    const marks = "0/|1:+.,*x;~<>[]{}≋01╎";
    const size = 14;
    function glyphs(ratio) {
      const atlas = surface(1, 1, 1).canvas;
      const cell = round(size * ratio);
      atlas.width = marks.length * cell;
      atlas.height = palette.length * cell;
      const c = atlas.getContext("2d");
      c.font = "bold " + round(9 * ratio) + "px Menlo,Consolas,monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      palette.forEach((t, k) => {
        c.fillStyle = t;
        for (let i = 0; i < marks.length; i++)
          c.fillText(marks[i], (i + 0.5) * cell, (k + 0.5) * cell);
      });
      const draw = (ctx, i, k, x, y, a) => {
        const w = size;
        ctx.globalAlpha = min(1, a);
        ctx.drawImage(
          atlas,
          (i % marks.length) * cell,
          k * cell,
          cell,
          cell,
          x - w / 2,
          y - w / 2,
          w,
          w,
        );
      };
      draw.release = () => {
        atlas.width = atlas.height = 1;
      };
      return draw;
    }

    // Cache complete rain columns so each streak only needs one quad.
    function columns(glyph, scale) {
      const atlas = surface(1, 1, 1).canvas,
        w = round(20 * scale),
        h = round(88 * scale);
      atlas.width = w * marks.length;
      atlas.height = h * 12;
      const c = atlas.getContext("2d");
      c.scale(w / 20, h / 88);
      for (let i = 0; i < marks.length; i++)
        for (let k = 0; k < 12; k++) {
          const length = 3 + 2 * (k % 4);
          for (let j = 0; j < length; j++) {
            const f = 1 - j / length;
            glyph(
              c,
              i + j * 7,
              j ? floor(k / 4) : 4,
              i * 20 + 8 + j * 0.5,
              k * 88 + 80 - j * 8.8,
              f * (0.2 + 0.8 * f) * (j ? 0.89 : 1),
            );
          }
        }
      if (batch) batch.atlas(7, atlas);
      return (ctx, p, id, x, y, gain) => {
        const row = 4 * p.color + (p.steps - 3) / 2;
        if (!ctx)
          return batch.quad(
            11,
            x - 8 * p.size,
            y - 80 * p.size,
            20 * p.size,
            88 * p.size,
            min(1, gain * p.size),
            (id % marks.length) / marks.length,
            row / 12,
            1 / marks.length,
            1 / 12,
          );
        ctx.globalAlpha = min(1, gain * p.size);
        ctx.drawImage(
          atlas,
          (id % marks.length) * w,
          row * h,
          w,
          h,
          x - 8 * p.size,
          y - 80 * p.size,
          20 * p.size,
          88 * p.size,
        );
      };
    }

    let W,
      H,
      column,
      ratio,
      drops = [];
    function resize(w, h, scale) {
      W = w;
      H = h;
      if (scale !== ratio) {
        ratio = scale;
        const fontScale = max(1.25, scale);
        const glyph = glyphs(fontScale);
        column = columns(glyph, fontScale);
        glyph.release();
      }
      const rng = random(880);
      // Evenly seed lanes, with independent depth and phase. A narrow range
      // of fall speeds keeps the fine rain legible without broad flashes.
      const lanes = max(1, round(W / 6)),
        count = round(min(2050, (W * H) / 1100) * 0.56);
      drops = Array.from({ length: count }, (_, i) => {
        const depth = rng(),
          phase = rng();
        return {
          x: (((i % lanes) + phase) * W) / lanes,
          y: rng() * (H + 76),
          speed: (93 + depth * 123) * 0.64,
          wind: rng() * 6.28,
          color: i % 9 === 0 ? 2 : i % 2,
          n: floor(rng() * 74),
          size: 0.61 + 0.34 * depth,
          steps: 3 + 2 * floor(3 * phase + 0.25),
        };
      });
    }
    function draw(c, t) {
      if (!column) return;
      const wind = sin(0.55 * t) * 4.5;
      for (const p of drops) {
        const y = ((p.y + t * p.speed) % (H + 76)) - 8;
        if (y - 80 * p.size > H) continue;
        const x = (p.x + W * 2 + wind + sin(p.wind + t * 0.68) * 3 - y * 0.05) % W;
        const gain = 0.55 + 0.035 * sin(p.wind + t * 1.8);
        column(c, p, p.n + floor(t * 4 + p.wind), x, y, gain);
      }
      if (c) c.globalAlpha = 1;
    }
    return { resize, draw };
  }
  return { lakePainter };
}
