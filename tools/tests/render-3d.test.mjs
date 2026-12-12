import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = name => fs.readFileSync(new URL("../../js/" + name, import.meta.url), "utf8");

test("宿主在视口进入后单次初始化，离屏、减少动态与历史挂起均停止动画", () => {
  let visible;
  let reduced = false;
  let changePreference;
  let scheduled;
  let running = false;
  let initialization = 0;
  let draws = 0;
  const canvas = new EventTarget();
  canvas.getContext = () => ({});
  const document = new EventTarget();
  const window = new EventTarget();
  window.JiangchengMotion = {
    observeVisibility(_root, callback) { visible = callback; return () => { visible = null; }; },
    reduced: () => reduced,
    onReduced(callback) { changePreference = callback; return () => {}; },
    raf(_id, callback) {
      scheduled = delta => { if (running) callback(delta); };
      running = true;
      return { pause() { running = false; }, resume() { running = true; }, dispose() { running = false; } };
    }
  };
  vm.runInNewContext(read("model-host.js"), { window, document, console });
  const host = window.JiangchengModelHost.createHost({
    id: "test", canvas, root: canvas,
    renderer: { init() { initialization++; }, render() { draws++; }, dispose() {} }
  });
  host.mount();
  host.mount();
  assert.equal(initialization, 0);
  visible(true);
  assert.equal(initialization, 1);
  assert.equal(draws, 1);
  scheduled(16);
  visible(false);
  scheduled(16);
  assert.equal(draws, 2);
  visible(true);
  reduced = true;
  changePreference(true);
  const frozen = draws;
  scheduled(16);
  assert.equal(draws, frozen);
  host.invalidate();
  assert.equal(draws, frozen + 1);
  const pagehide = new Event("pagehide");
  Object.defineProperty(pagehide, "persisted", { value: true });
  window.dispatchEvent(pagehide);
  host.invalidate();
  assert.equal(draws, frozen + 1);
  window.dispatchEvent(new Event("pageshow"));
  assert.equal(initialization, 1);
  host.dispose();
  assert.equal(visible, null);
});

test("低帧率降级需要连续 30 帧，依次经过后期、DPR 和静帧", () => {
  const window = {};
  vm.runInNewContext(read("model-host.js"), { window });
  const monitor = window.JiangchengModelHost.createPerformanceMonitor();
  for (let i = 0; i < 29; i++) assert.equal(monitor.record(24), 0);
  assert.equal(monitor.record(16), 0);
  for (let level = 0; level < 4; level++) {
    for (let frame = 0; frame < 29; frame++) assert.equal(monitor.record(24), level);
    assert.equal(monitor.record(24), level + 1);
  }
  for (let frame = 0; frame < 35; frame++) assert.equal(monitor.record(24), 4);
});

test("首页初始预设没有航向时，减少动态仍画出静态纸船", () => {
  const window = new EventTarget();
  const hero = new EventTarget();
  const document = { querySelector: () => ({ closest: () => hero }) };
  const context = { window, document };
  vm.runInNewContext(read("model-gl.js"), context);
  const boat = { x: 54, y: 50 };
  window.JiangchengScene = { instance: {
    getState: () => ({ tod: "day", boat, camera: { x: 0, y: 0, scale: 1 }, cameraProgress: 0 }),
    getPresets: () => [{ boat }]
  } };
  const draws = [];
  window.JiangchengGL.mount = (_slot, setup) => {
    const render = setup({
      builder: window.JiangchengGL.builder, mesh: geometry => geometry,
      signal: new AbortController().signal, invalidate() {}
    });
    render({
      time: 0, delta: 0, reduced: true, aspect: 1.6,
      clear() {}, camera() {}, atmosphere() {}, draw: (mesh, options) => draws.push({ mesh, options })
    });
  };
  vm.runInNewContext(read("scene-river.js"), context);
  const foldedHull = draws.at(-1);
  assert.ok(foldedHull.mesh.data.length > 100);
  assert.ok(foldedHull.options.position.every(Number.isFinite));
  assert.ok(foldedHull.options.rotation.every(Number.isFinite));
});
