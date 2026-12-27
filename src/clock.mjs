// The scene clock advances on display frames alone. Its inputs describe the
// current geometry and visibility. There is no pointer or scroll input path.
export function ambientDriver(paint, complete, failure) {
  let layout,
    token = null,
    last = null,
    due = 0,
    time = 3.42,
    dirty = false,
    failed = false;
  let interval = 1000 / 60;
  function sleep() {
    if (token !== null) cancelAnimationFrame(token);
    token = last = null;
    due = 0;
    paint.stop?.();
  }
  function draw(stamp) {
    token = null;
    if (failed || !layout) return;
    if (layout.moving && last !== null && stamp < due - 1) {
      token = requestAnimationFrame(draw);
      return;
    }
    try {
      if (layout.moving && last !== null)
        time += Math.max(0, Math.min(0.09, (stamp - last) / 1000));
      const engine = paint({ ...layout, time });
      interval = 1000 / (engine === "2d" ? 30 : 60);
      if (dirty) {
        dirty = false;
        complete(engine);
      }
      if (layout.moving) {
        due = last !== null && stamp < due + interval ? due + interval : stamp + interval;
        last = stamp;
        token = requestAnimationFrame(draw);
      } else sleep();
    } catch {
      failed = true;
      sleep();
      failure();
    }
  }
  return (data) => {
    if (failed) return;
    if (data.sleep) {
      sleep();
      return;
    }
    layout = data;
    dirty = true;
    if (token === null) token = requestAnimationFrame(draw);
  };
}
