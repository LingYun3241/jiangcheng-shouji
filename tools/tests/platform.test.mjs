import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = relativePath => fs.readFileSync(path.join(projectRoot, relativePath), "utf8");

function createElement(overrides = {}) {
  return {
    dataset: {},
    style: {
      values: {},
      setProperty(name, value) { this.values[name] = value; }
    },
    attributes: {},
    listeners: {},
    classList: {
      values: new Set(),
      add(name) { this.values.add(name); },
      remove(name) { this.values.delete(name); },
      contains(name) { return this.values.has(name); }
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(type, listener) { this.listeners[type] = listener; },
    removeEventListener(type) { delete this.listeners[type]; },
    dispatch(type, event = {}) { this.listeners[type]?.({ type, preventDefault() {}, ...event }); },
    append() {},
    ...overrides
  };
}

function load(relativePath, context) {
  vm.runInNewContext(read(relativePath), context, { filename: relativePath });
  return context.window;
}

test("纸纹生成一次并仅用于文字区之外", () => {
  const root = createElement();
  const canvas = createElement({
    width: 0,
    height: 0,
    getContext() {
      return {
        createImageData(width, height) {
          return { data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData() {}
      };
    },
    toDataURL() {
      return "data:image/png;base64,fiber";
    }
  });
  const document = {
    documentElement: root,
    createElement: () => canvas,
    querySelector: () => ({ getBoundingClientRect: () => ({ left: 120, right: 1320 }) })
  };
  const window = {
    document,
    innerWidth: 1440,
    requestIdleCallback: callback => callback(),
    setTimeout,
    addEventListener() {}
  };
  window.window = window;
  const api = load("js/paper-texture.js", { window, document, console }).JiangchengPaper;
  api.schedule();
  assert.equal(root.dataset.paperTexture, "ready");
  assert.equal(root.style.values["--paper-fiber"], 'url("data:image/png;base64,fiber")');
  assert.equal(root.style.values["--paper-fiber-strength"], "0.4");
  assert.match(root.style.values["--paper-fiber-mask"], /transparent 9\.833%/);
  assert.equal(canvas.width, 256);
  assert.equal(canvas.height, 256);

  const css = read("css/site.css");
  assert.match(css, /body::before[\s\S]*var\(--paper-fiber, none\)/);
  assert.match(css, /mask-image:\s*var\(--paper-fiber-mask/);
  assert.match(css, /opacity:\s*calc\(\.2 \+ var\(--paper-fiber-strength/);
});

test("纸纹能力缺失时保持静态回退", () => {
  const root = createElement();
  const document = {
    documentElement: root,
    createElement: () => createElement({ getContext: () => null }),
    querySelector: () => null
  };
  const window = { document, innerWidth: 1440, requestIdleCallback: callback => callback(), setTimeout, addEventListener() {} };
  window.window = window;
  const api = load("js/paper-texture.js", { window, document, console }).JiangchengPaper;
  api.schedule();
  assert.equal(root.dataset.paperTexture, "fallback");
  assert.equal(root.style.values["--paper-fiber"], undefined);
});

test("跨页转场声明原生支持、文件协议回退和减少动态关闭", () => {
  const root = createElement();
  const document = { documentElement: root };
  const window = {
    document,
    location: { protocol: "file:" },
    CSS: { supports: () => true },
    addEventListener(type, listener) { this.listeners ??= {}; this.listeners[type] = listener; },
    setTimeout
  };
  window.window = window;
  load("js/view-transition.js", { window, document, console });
  assert.equal(root.dataset.viewTransition, "fallback");
  window.listeners.pageshow();
  assert.equal(root.classList.contains("is-arriving"), true);

  function navigationStyle(protocol) {
    const styles = [];
    const document = {
      documentElement: createElement(),
      head: { append: style => styles.push(style) },
      createElement, startViewTransition() {}, addEventListener() {}
    };
    const window = {
      location: { protocol }, CSS: { supports: () => true }, addEventListener() {}
    };
    load("js/boot.js", { window, document });
    return styles;
  }

  const css = read("css/site.css");
  assert.doesNotMatch(css, /@view-transition\s*\{\s*navigation:\s*auto;/);
  assert.deepEqual(navigationStyle("file:"), []);
  for (const protocol of ["http:", "https:"]) {
    const [style] = navigationStyle(protocol);
    assert.equal(style.media, "(prefers-reduced-motion: no-preference)");
    assert.match(style.textContent, /@view-transition\s*\{\s*navigation:\s*auto;/);
  }
  assert.match(css, /view-transition-name:\s*scenery-image/);
  assert.match(css, /view-transition-name:\s*food-image/);
  assert.match(css, /view-transition-name:\s*culture-image/);
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*::view-transition-group/);
});

test("未来 WebGL 宿主只在显式挂载时创建上下文并处理丢失恢复", () => {
  const context = createElement({
    isContextLost: () => false
  });
  const canvas = createElement({
    getContext(type) {
      assert.equal(type, "webgl2");
      return context;
    }
  });
  const renderer = {
    events: [],
    init(value) { this.events.push(["init", value]); },
    render(state) { this.events.push(["render", state.level]); },
    pause() { this.events.push(["pause"]); },
    restore() { this.events.push(["restore"]); },
    dispose() { this.events.push(["dispose"]); }
  };
  const motion = {
    reduced: () => false,
    raf(owner, callback) {
      this.callback = callback;
      return { pause() {}, resume() {}, dispose() {} };
    }
  };
  const window = { JiangchengMotion: motion };
  window.window = window;
  const api = load("js/model-host.js", { window, document: {}, console }).JiangchengModelHost;
  const host = api.createHost({ id: "river", canvas, renderer });
  assert.equal(host.getState().status, "idle");
  assert.equal(canvas.getContext, host.canvas.getContext);

  host.mount();
  assert.equal(host.getState().status, "ready");
  assert.deepEqual(renderer.events[0], ["init", context]);
  motion.callback(16);
  assert.equal(host.getState().frames, 1);

  canvas.dispatch("webglcontextlost");
  assert.equal(host.getState().status, "lost");
  canvas.dispatch("webglcontextrestored");
  assert.equal(host.getState().status, "ready");
  host.dispose();
  assert.equal(host.getState().status, "disposed");
});

test("未来模型交互代理默认不创建 DOM、不拦截操作", () => {
  const slot = createElement({ hidden: true, children: [] });
  const events = [];
  const eventTarget = {
    dispatchEvent(event) { events.push(event); }
  };
  const window = {
    CustomEvent: class CustomEvent {
      constructor(type, options) { this.type = type; this.detail = options.detail; }
    }
  };
  window.window = window;
  const api = load("js/model-host.js", { window, document: {}, console }).JiangchengModelHost;
  const proxy = api.createProxy({ id: "tower", slot, eventTarget });
  assert.equal(slot.children.length, 0);
  assert.equal(slot.hidden, true);
  assert.equal(proxy.active, false);

  proxy.activate();
  assert.equal(proxy.active, true);
  assert.equal(slot.hidden, false);
  assert.equal(slot.attributes.role, "group");
  assert.equal(slot.attributes.tabindex, "0");
  slot.dispatch("pointerdown", { clientX: 12, clientY: 20, pointerType: "mouse" });
  slot.dispatch("keydown", { key: "ArrowLeft" });
  assert.deepEqual(events.map(event => event.detail.type), ["pointerdown", "keydown"]);
  proxy.deactivate();
  assert.equal(slot.hidden, true);
});

test("性能监控连续低帧率时按顺序降级", () => {
  const window = {};
  window.window = window;
  const api = load("js/model-host.js", { window, document: {}, console }).JiangchengModelHost;
  const monitor = api.createPerformanceMonitor();
  for (let index = 0; index < 30; index += 1) monitor.record(40);
  assert.equal(monitor.getLevel(), 1);
  for (let index = 0; index < 30; index += 1) monitor.record(40);
  assert.equal(monitor.getLevel(), 2);
  monitor.record(16);
  assert.equal(monitor.getLevel(), 2);
});

test("拾忆地图首次进入视口后绘制路径，减少动态直接完成", () => {
  const source = read("js/reading-progress.js");
  assert.match(source, /\[data-map-figure\]/);
  assert.match(source, /classList\.add\("is-drawn"\)/);
  assert.match(source, /motion\.reduced\(\)/);
});
