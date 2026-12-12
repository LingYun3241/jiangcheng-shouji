import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

function loadModel(name, slotName) {
  const card = { details: { open: false, addEventListener() {} } };
  const paths = Array.from({ length: 3 }, () => ({ setAttribute(attribute, value) { this[attribute] = value; } }));
  const bridgeFigure = { querySelectorAll: () => paths, querySelector: () => null };
  const listeners = new Map();
  const slot = {
    dataset: {},
    closest: selector => ({ querySelector: () => selector === "#bridge" ? bridgeFigure : card.details }),
    addEventListener(type, listener) { listeners.set(type, listener); }
  };
  const orbit = { hovered: false, eye: (_frame, distance) => [0, 0, distance] };
  let render;
  let invalidations = 0;
  const window = {
    JiangchengGL: {
      mount(element, setup) {
        assert.equal(element, slot);
        render = setup({
          mesh: builder => builder.operations,
          builder() {
            const operations = [];
            const record = type => (...args) => operations.push({ type, args });
            return { operations, tri: record("tri"), quad: record("quad"), box: record("box"), beam: record("beam") };
          },
          orbit: () => orbit,
          invalidate() { invalidations += 1; }
        });
      }
    }
  };
  const document = { querySelector: selector => selector.includes(`"${slotName}"`) ? slot : null };
  const file = new URL(`../../js/model-${name}.js`, import.meta.url);
  assert.doesNotThrow(() => readFileSync(file, "utf8"), `${name} model is available`);
  vm.runInNewContext(readFileSync(file, "utf8"), { window, document });

  return {
    slot, card, orbit, listeners, paths,
    invalidations: () => invalidations,
    draw(overrides = {}) {
      const draws = [];
      let camera;
      render({
        time: 0, delta: 0, reduced: true, aspect: 1.8,
        clear() {}, camera(eye, target) { camera = { eye, target }; },
        draw(mesh, options) { draws.push({ mesh, options }); },
        ...overrides
      });
      return { draws, camera };
    }
  };
}

test("黄鹤楼有五层独立收分飞檐和高于四角的攒尖顶", () => {
  const tower = loadModel("tower", "tower");
  const roofBands = tower.draw().draws.flatMap(({ mesh }) => {
    const roofVertices = mesh.filter(({ type }) => type === "quad" || type === "tri")
      .flatMap(({ type, args }) => args.slice(0, type === "quad" ? 4 : 3));
    return roofVertices.length >= 80 ? [roofVertices] : [];
  });
  assert.equal(roofBands.length, 5);
  const widths = roofBands.map(vertices => Math.max(...vertices.map(point => point[0])));
  assert.ok(widths[0] > 1.4 && widths[0] < 1.8);
  assert.ok(widths.every((width, level) => level === 0 || width < widths[level - 1]));
  for (const vertices of roofBands) {
    const edge = Math.max(...vertices.map(point => point[0]));
    const eave = vertices.filter(point => Math.abs(point[2] - edge) < 0.0001);
    const corner = eave.find(point => Math.abs(point[0] - edge) < 0.0001);
    const center = eave.find(point => Math.abs(point[0]) < 0.0001);
    assert.ok(corner && center && corner[1] > center[1] + 0.1);
  }
  const top = roofBands.at(-1).reduce((highest, point) => point[1] > highest[1] ? point : highest);
  assert.ok(Math.abs(top[0]) < 0.03 && Math.abs(top[2]) < 0.03 && top[1] >= 4.8 && top[1] < 5.7);
});

test("黄鹤楼命中筛选重新绘制，游览笔记展开时推近镜头", () => {
  const tower = loadModel("tower", "tower");
  const rest = tower.draw();
  tower.slot.dataset.highlighted = "true";
  tower.listeners.get("jiangcheng:tower-filter")();
  assert.ok(tower.invalidations() > 0);
  const highlighted = tower.draw();
  assert.ok(highlighted.draws.some(({ options }, index) => (options?.glow || 0) > (rest.draws[index].options?.glow || 0)));
  tower.card.details.open = true;
  assert.ok(tower.draw({ reduced: false, delta: 0.25 }).camera.eye[2] < rest.camera.eye[2]);
});

test("桥梁先保留中央缺口，再完成 16 节桁架并在通车阶段点亮桥面", () => {
  const bridge = loadModel("bridge", "culture-bridge");
  function inspect(stage) {
    bridge.slot.dataset.stage = String(stage);
    bridge.slot.dataset.progress = String(stage / 3);
    return bridge.draw().draws;
  }
  function lateralBays(draws) {
    const beams = draws.flatMap(({ mesh }) => mesh).filter(({ type }) => type === "beam");
    return new Set(beams.flatMap(({ args: [from, to] }) => (
      Math.abs(from[0] - to[0]) === 1.25 && Math.abs(from[1] - to[1]) > 0.6 && from[2] === to[2]
        ? [Math.min(from[0], to[0])] : []
    )));
  }
  const start = inspect(1);
  assert.equal(lateralBays(start).size, 12);
  assert.equal(lateralBays(start).has(-1.25), false);
  assert.equal(lateralBays(start).has(0), false);
  const closed = inspect(2);
  assert.equal(lateralBays(closed).size, 16);
  assert.equal(Math.min(...lateralBays(closed)), -10);
  assert.equal(Math.max(...lateralBays(closed)), 8.75);
  const beams = closed.flatMap(({ mesh }) => mesh).filter(({ type }) => type === "beam");
  assert.ok(beams.filter(({ args: [a, b] }) => a[1] === b[1] && a[0] !== b[0]).length > 40);
  const open = inspect(3);
  assert.equal(lateralBays(open).size, 16);
  assert.equal(closed.some(({ options }) => options?.glow > 0.1), false);
  const lights = open.filter(({ options }) => options?.glow > 0.1).flatMap(({ mesh }) => mesh);
  assert.ok(lights.filter(({ type }) => type === "box").length >= 12);
  assert.doesNotMatch(bridge.paths[0].d, /M320\.00/);
  assert.match(bridge.paths[1].d, /M320\.00/);
  assert.equal((bridge.paths[2].d.match(/h3/g) || []).length, 16);
});
