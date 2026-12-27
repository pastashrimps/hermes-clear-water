import assert from "node:assert/strict";
import { test } from "node:test";
import { ambientDriver } from "../src/clock.mjs";

function display(hz) {
  let now = 0;
  let pending;
  globalThis.requestAnimationFrame = (fn) => {
    assert.equal(pending, undefined, "only one display callback can be queued");
    pending = fn;
    return 1;
  };
  globalThis.cancelAnimationFrame = () => {
    pending = undefined;
  };
  return {
    step(count = 1) {
      for (let i = 0; i < count; i++) {
        const frame = pending;
        pending = undefined;
        now += 1000 / hz;
        frame?.(now);
      }
    },
    idle: () => !pending,
  };
}

for (const [engine, fps] of [
  ["gpu", 60],
  ["2d", 30],
]) {
  test(
    engine + " maintains its cadence, pauses without catching up and supports a still frame",
    () => {
      for (const hz of [60, 90, 120, 144, 165, 240]) {
        const screen = display(hz);
        let count = 0,
          time,
          replies = 0;
        const receive = ambientDriver(
          (frame) => {
            time = frame.time;
            count++;
            return engine;
          },
          () => replies++,
          () => assert.fail("drawing failed"),
        );
        receive({ moving: true });
        screen.step(hz * 60);
        assert.ok(Math.abs(count - fps * 60) <= 1, "cadence at " + hz + " Hz");
        assert.equal(replies, 1, "no per-frame messages");
        const before = time;
        receive({ sleep: true });
        assert.ok(screen.idle());
        screen.step(hz * 15);
        receive({ moving: true });
        screen.step();
        assert.equal(time, before);
        screen.step(hz);
        assert.ok(time - before > 0.95);
        receive({ moving: false });
        screen.step();
        assert.ok(screen.idle());
      }
    },
  );
}

test("layout bursts coalesce and a failed painter stops scheduling work", () => {
  const screen = display(60);
  let failures = 0;
  const widths = [];
  const receive = ambientDriver(
    ({ width }) => {
      widths.push(width);
      throw Error("render context lost");
    },
    () => assert.fail(),
    () => failures++,
  );
  for (let width = 100; width <= 1200; width++) receive({ moving: true, width });
  screen.step();
  receive({ moving: true, width: 1400 });
  assert.ok(screen.idle());
  assert.deepEqual(widths, [1200]);
  assert.equal(failures, 1);
});
