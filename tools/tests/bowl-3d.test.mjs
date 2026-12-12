import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const modelPath = new URL("../../js/model-bowl.js", import.meta.url);

function mountBowl() {
  const details = Object.assign(new EventTarget(), { open: false });
  const button = Object.assign(new EventTarget(), { setAttribute() {}, removeAttribute() {} });
  const slot = { getBoundingClientRect: () => ({ top: 0, bottom: 400, height: 400 }) };
  const elements = {
    '[data-model-slot="bowl"]': slot, "#recipe-noodles details": details, "[data-mix-bowl]": button
  };
  let setup;
  runInNewContext(readFileSync(modelPath, "utf8"), {
    window: { JiangchengGL: { mount(element, initialize) { assert.equal(element, slot); setup = initialize; } } },
    document: { querySelector: selector => elements[selector], querySelectorAll: () => [] }
  });

  const meshes = [];
  let invalidations = 0;
  const controller = new AbortController();
  const render = setup({
    builder() {
      const shapes = [];
      return {
        shapes,
        lathe: (profile, segments, color) => shapes.push({ kind: "lathe", profile, segments, color }),
        tube: (points, radius, sides, color) => shapes.push({ kind: "tube", points, radius, sides, color }),
        box: (center, size, color) => shapes.push({ kind: "box", center, size, color }),
        quad: (a, b, c, d, color) => shapes.push({ kind: "surface", vertices: [a, b, c, d], color }),
        tri: (a, b, c, color) => shapes.push({ kind: "surface", vertices: [a, b, c], color })
      };
    },
    mesh({ shapes }) { meshes.push(shapes); return shapes; },
    orbit: () => ({ eye: () => [0, 3, 6], hovered: false }),
    signal: controller.signal,
    invalidate() { invalidations++; }
  });

  function frame(time, delta, reduced = false) {
    const draws = [];
    render({ time, delta, reduced, aspect: 1.77, clear() {}, camera() {}, draw(mesh, transform = {}) { draws.push({ mesh, transform }); } });
    return draws.filter(({ mesh }) => mesh.some(shape => shape.kind === "tube"));
  }

  return { details, button, meshes, frame, controller, invalidations: () => invalidations };
}

test("热干面有连续白瓷碗沿和围绕碗心的细管面条", () => {
  const { meshes } = mountBowl();
  const shapes = meshes.flat();
  const ceramic = shapes.filter(({ kind }) => kind === "lathe");
  assert.ok(ceramic.some(({ segments, profile }) => segments >= 36 && profile.some(([radius, y]) => radius >= 1.18 && y >= .73)));
  assert.ok(ceramic.some(({ profile }) => profile.some(([radius, y]) => radius < .7 && y <= .1)));
  const strands = shapes.filter(({ kind }) => kind === "tube");
  assert.ok(strands.length >= 45 && strands.length <= 62);
  let curled = 0;
  for (const { points, radius, sides } of strands) {
    assert.ok(radius > .015 && radius < .04 && sides >= 7);
    assert.ok(points.length >= 20 && points.every(([x, y, z]) => Math.hypot(x, z) < 1.15 && y > .68));
    let turning = 0;
    for (let index = 1; index < points.length; index++) {
      const [x0,, z0] = points[index - 1];
      const [x1,, z1] = points[index];
      turning += Math.atan2(x0 * z1 - z0 * x1, x0 * x1 + z0 * z1);
    }
    if (turning > 2.6) curled++;
  }
  assert.ok(curled >= strands.length * .4, "多数面条需要有明显盘绕");
  assert.ok(shapes.filter(({ kind }) => kind === "box").length > 10, "萝卜丁与点缀保留独立几何");
});

test("展开食记和按钮都能翻拌，减少动态保持面条静态", () => {
  const { details, button, frame, controller, invalidations } = mountBowl();
  frame(0, 0);
  details.open = true;
  details.dispatchEvent(new Event("toggle"));
  const mixed = frame(.4, .4);
  assert.ok(mixed.some(({ transform }) => Math.abs(transform.position?.[1] || 0) > .018));
  assert.ok(mixed.some(({ transform }) => Math.abs(transform.rotation?.[1] || 0) > .15));
  assert.equal(invalidations(), 1);

  const reducedPose = frame(.8, .4, true);
  assert.ok(reducedPose.every(({ transform }) => transform.coating === 1 && !transform.position[1]));
  assert.deepEqual(frame(1, .2, true), reducedPose);
  frame(3, 2.2);
  button.dispatchEvent(new Event("click"));
  assert.ok(frame(3.5, .5).some(({ transform }) => Math.abs(transform.position?.[1] || 0) > .018));
  assert.equal(invalidations(), 2);
  controller.abort();
  button.dispatchEvent(new Event("click"));
  assert.equal(invalidations(), 2);
});

test("拌面期间忽略重复点击，完成后保留拌匀酱色", () => {
  const { button, frame, invalidations } = mountBowl();
  const initial = frame(0, 0);
  button.dispatchEvent(new Event("click"));
  frame(.5, .5);
  button.dispatchEvent(new Event("click"));
  assert.equal(invalidations(), 1);
  const finished = frame(3, 2.5);
  assert.ok(finished.some(({ transform }) => transform.coating === 1));
  assert.ok(initial.every(({ transform }) => transform.coating !== 1));
  assert.ok(finished.every(({ transform }) => !transform.position?.[1]));
});
