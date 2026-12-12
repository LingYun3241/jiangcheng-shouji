import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

function runCandidate(name, { query = "?prototype=3d", issued = false, state = "idle" } = {}) {
  const businessState = {
    issued,
    dataset: { state },
    classList: { contains: value => value === "is-issued" && businessState.issued }
  };
  const slot = Object.assign(new EventTarget(), { closest: () => businessState });
  let render;
  let changes;
  let now = 0;
  let invalidations = 0;
  const selectedSlots = [];
  const draws = [];
  const window = {
    location: { search: query },
    JiangchengGL: {
      mount(target, setup) {
        assert.equal(target, slot);
        render = setup({
          builder() {
            return {
              box() {}, beam() {}, quad() {}, tri() {}, lathe() {}, tube() {}
            };
          },
          mesh: builder => builder,
          signal: new AbortController().signal,
          invalidate() { invalidations += 1; }
        });
      }
    }
  };
  vm.runInNewContext(fs.readFileSync(new URL(`../../js/model-${name}.js`, import.meta.url), "utf8"), {
    window,
    document: {
      querySelector(selector) {
        selectedSlots.push(selector);
        return slot;
      }
    },
    performance: { now: () => now },
    URLSearchParams,
    MutationObserver: class {
      constructor(callback) { changes = callback; }
      observe() {}
      disconnect() {}
    }
  });
  return {
    businessState,
    selectedSlots,
    change() { changes(); },
    elapse(seconds) { now += seconds * 1000; },
    invalidations: () => invalidations,
    tick({ delta = 1 / 60, reduced = false } = {}) {
      draws.length = 0;
      assert.equal(typeof render, "function", "候选模型必须挂载渲染器");
      now += delta * 1000;
      render({ delta, reduced, aspect: 16 / 9, clear() {}, camera() {}, draw: (mesh, options) => draws.push(options) });
      return [...draws];
    }
  };
}

test("通行证显式开启 WebGL，问询亭默认候选可退回 SVG", () => {
  assert.equal(runCandidate("pass", { query: "" }).selectedSlots.length, 0);
  assert.deepEqual(runCandidate("pass").selectedSlots, ['[data-model-slot="pass"]']);
  assert.deepEqual(runCandidate("kiosk", { query: "" }).selectedSlots, ['[data-model-slot="kiosk"]']);
  assert.equal(runCandidate("kiosk", { query: "?prototype=svg" }).selectedSlots.length, 0);
});

test("签发时通行证绕 Y 轴翻至背面，落章后退出回正面", () => {
  const view = runCandidate("pass");
  const front = view.tick();
  assert.equal(front.length, 1);
  assert.equal(front[0].rotation[1], 0);

  view.businessState.issued = true;
  view.change();
  assert.equal(view.invalidations(), 1);
  const duringTurn = view.tick({ delta: .2 });
  assert.ok(duringTurn[0].rotation[1] > 0 && duringTurn[0].rotation[1] < Math.PI);
  let back;
  for (let index = 0; index < 75; index++) back = view.tick();
  assert.equal(back.length, 2);
  assert.equal(back[0].rotation[1], Math.PI);
  assert.ok(Math.abs(back[1].position[2]) < .001, "落章停在印面上");

  view.businessState.issued = false;
  const exited = view.tick({ reduced: true });
  assert.equal(exited[0].rotation[1], 0);
  assert.equal(exited.length, 1);
});

test("减少动态时已签发状态直接显示背面和签章", () => {
  const view = runCandidate("pass", { issued: true });
  const first = view.tick({ reduced: true });
  assert.equal(first.length, 2);
  assert.equal(first[0].rotation[1], Math.PI);
  assert.ok(Math.abs(first[1].position[2]) < .001);
});

test("签发时通行证处于屏幕外，返回视口首帧显示完成签发的背面", () => {
  const view = runCandidate("pass");
  view.tick();
  view.businessState.issued = true;
  view.change();
  view.elapse(2);
  const resumed = view.tick({ delta: 0 });
  assert.equal(resumed[0].rotation[1], Math.PI);
  assert.ok(Math.abs(resumed[1].position[2]) < .001);
});

test("问询亭灯把加载结束与真实失败区分开，且不会从未经验证的 ready 声明亮起", () => {
  const view = runCandidate("kiosk");
  const lamp = () => [...view.tick().at(-1).tint];
  const idle = lamp();
  for (const state of ["loading", "embedded-unverified", "ready"]) {
    view.businessState.dataset.state = state;
    assert.deepEqual(lamp(), idle, `${state} 保持中性色`);
  }

  view.businessState.dataset.state = "failure";
  view.change();
  assert.equal(view.invalidations(), 1);
  const failure = lamp();
  assert.notDeepEqual(failure, idle);
  assert.ok(failure[0] > failure[1] && failure[0] > failure[2], "确认失败时呈朱砂色");
});
