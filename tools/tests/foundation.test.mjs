import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadClassicScript(relativePath, overrides = {}) {
  const source = fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
  const listeners = new Map();
  const documentListeners = new Map();
  const documentElement = {
    dataset: {},
    setAttribute(name, value) {
      this[name] = value;
    },
    removeAttribute(name) {
      delete this[name];
    }
  };
  const document = {
    hidden: false,
    documentElement,
    addEventListener(type, listener) {
      documentListeners.set(type, listener);
    },
    removeEventListener(type) {
      documentListeners.delete(type);
    },
    dispatch(type) {
      documentListeners.get(type)?.({ type });
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    createElement(tagName) {
      return {
        tagName,
        dataset: {},
        attributes: {},
        children: [],
        className: "",
        textContent: "",
        hidden: false,
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        append(child) {
          this.children.push(child);
        },
        replaceChildren(...children) {
          this.children = children;
        },
        addEventListener(type, listener) {
          this.listeners ??= {};
          this.listeners[type] = listener;
        }
      };
    },
    ...overrides.document
  };
  const frames = [];
  const pendingFrames = new Map();
  let nextFrameId = 0;
  const storage = new Map();
  const mediaListeners = new Map();
  const mediaQuery = {
    matches: false,
    addEventListener(type, listener) {
      mediaListeners.set(type, listener);
    },
    removeEventListener(type) {
      mediaListeners.delete(type);
    },
    dispatch(matches) {
      this.matches = matches;
      mediaListeners.get("change")?.({ matches });
    }
  };
  const window = {
    document,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    },
    matchMedia: () => mediaQuery,
    requestAnimationFrame(callback) {
      nextFrameId += 1;
      frames.push(nextFrameId);
      pendingFrames.set(nextFrameId, callback);
      return nextFrameId;
    },
    cancelAnimationFrame(id) {
      const index = frames.indexOf(id);
      if (index >= 0) frames.splice(index, 1);
      pendingFrames.delete(id);
    },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
    dispatchEvent(event) {
      listeners.get(event.type)?.(event);
    },
    CustomEvent: class CustomEvent {
      constructor(type, options = {}) {
        this.type = type;
        this.detail = options.detail;
      }
    },
    location: { pathname: "/index.html", search: "" },
    ...overrides.window
  };
  window.window = window;
  const context = vm.createContext({
    window,
    document,
    localStorage: window.localStorage,
    matchMedia: window.matchMedia,
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
    CustomEvent: window.CustomEvent,
    URL,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    console
  });
  vm.runInContext(source, context, { filename: relativePath });
  return { window, document, frames, pendingFrames, mediaQuery, storage };
}

function runFrame(frames, pendingFrames, time) {
  const frameId = frames.shift();
  const callback = pendingFrames.get(frameId);
  pendingFrames.delete(frameId);
  assert.equal(typeof callback, "function", "应存在待执行帧");
  callback(time);
}

test("motion 使用单一 rAF，空闲、暂停和隐藏时不空转", () => {
  const { window, document, frames, pendingFrames } = loadClassicScript("js/motion.js");
  const motion = window.JiangchengMotion;
  const updates = [];
  const handle = motion.raf("carousel", delta => updates.push(delta));

  assert.equal(frames.length, 1);
  runFrame(frames, pendingFrames, 100);
  assert.deepEqual(updates, [0]);
  assert.equal(frames.length, 1);
  runFrame(frames, pendingFrames, 116);
  assert.deepEqual(updates, [0, 16]);

  handle.pause();
  assert.equal(frames.length, 0);
  handle.resume();
  assert.equal(frames.length, 1);
  runFrame(frames, pendingFrames, 500);
  assert.deepEqual(updates, [0, 16, 0], "恢复后的首帧不追赶暂停时间");

  document.hidden = true;
  document.dispatch("visibilitychange");
  assert.equal(frames.length, 0);
  document.hidden = false;
  document.dispatch("visibilitychange");
  assert.equal(frames.length, 1);

  handle.dispose();
  assert.equal(frames.length, 0);
  assert.equal(motion.getActiveTaskCount(), 0);
});

test("motion 区分一次性入场和持续可见性观察", () => {
  const observers = [];
  class FakeIntersectionObserver {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.connected = [];
      this.disconnected = false;
      observers.push(this);
    }
    observe(element) {
      this.connected.push(element);
    }
    disconnect() {
      this.disconnected = true;
    }
  }
  const { window } = loadClassicScript("js/motion.js", {
    window: { IntersectionObserver: FakeIntersectionObserver }
  });
  const motion = window.JiangchengMotion;
  const once = [];
  const visible = [];
  const element = {};

  motion.observeOnce(element, () => once.push("enter"));
  motion.observeVisibility(element, state => visible.push(state));
  assert.equal(observers.length, 2);
  observers[0].callback([{ isIntersecting: true, intersectionRatio: 0.2 }]);
  observers[0].callback([{ isIntersecting: true, intersectionRatio: 0.8 }]);
  assert.deepEqual(once, ["enter"]);
  assert.equal(observers[0].disconnected, true);

  observers[1].callback([{ isIntersecting: true, intersectionRatio: 0.3 }]);
  observers[1].callback([{ isIntersecting: false, intersectionRatio: 0 }]);
  observers[1].callback([{ isIntersecting: true, intersectionRatio: 0.7 }]);
  assert.deepEqual(visible, [true, false, true]);
  assert.equal(observers[1].disconnected, false);
});

test("motion 统一读取并订阅减少动态偏好", () => {
  const { window, mediaQuery } = loadClassicScript("js/motion.js");
  const motion = window.JiangchengMotion;
  const states = [];
  const unsubscribe = motion.onReduced(value => states.push(value));
  assert.equal(motion.reduced(), false);
  mediaQuery.dispatch(true);
  assert.equal(motion.reduced(), true);
  unsubscribe();
  mediaQuery.dispatch(false);
  assert.deepEqual(states, [true]);
});

test("motion 提供统一弹簧并收敛到目标值", () => {
  const { window } = loadClassicScript("js/motion.js");
  const motion = window.JiangchengMotion;
  const spring = motion.spring({ stiffness: 170, damping: 22, mass: 1 });
  spring.setTarget(10);
  let value = 0;
  for (let index = 0; index < 240; index += 1) {
    value = spring.step(16, value, 0);
  }
  assert.ok(Math.abs(value - 10) < 0.01, `弹簧应收敛，当前 ${value}`);
  assert.equal(spring.getTarget(), 10);
});

test("motion 在无 IntersectionObserver 时立即完成一次性入场", () => {
  const { window } = loadClassicScript("js/motion.js");
  const motion = window.JiangchengMotion;
  const entered = [];
  const cleanup = motion.observeOnce({}, () => entered.push("enter"));
  assert.deepEqual(entered, ["enter"]);
  assert.equal(typeof cleanup, "function");
});

test("时段系统支持 auto 与四种手动时段，并保留用户优先级", () => {
  const { window, document, storage } = loadClassicScript("js/time-of-day.js", {
    window: { location: { pathname: "/food.html", search: "" } }
  });
  const time = window.JiangchengTime;
  assert.equal(time.pagePersonality("food"), "dawn");
  assert.equal(time.pagePersonality("scenery"), "dusk");
  assert.equal(time.pagePersonality("culture"), "night");
  assert.equal(time.pagePersonality("guide"), "day");
  assert.equal(time.resolve("auto", "culture"), "night");

  time.initialize();
  assert.equal(time.getMode(), "auto");
  assert.equal(time.getActual(), "dawn");
  assert.equal(document.documentElement.dataset.tod, "dawn");

  time.setMode("night");
  assert.equal(time.getMode(), "night");
  assert.equal(time.getActual(), "night");
  assert.equal(storage.get("jiangcheng-time-of-day"), "night");

  time.setMode("auto");
  assert.equal(time.getMode(), "auto");
  assert.equal(time.getActual(), "dawn");
});

test("Sites 无扩展名地址保留自动时段", () => {
  for (const [pathname, expected] of [["/", "day"], ["/scenery", "dusk"], ["/food", "dawn"], ["/culture", "night"]]) {
    const { window } = loadClassicScript("js/time-of-day.js", {
      window: { location: { pathname, search: "" } }
    });
    assert.equal(window.JiangchengTime.getActual(), expected);
  }
});

test("时段系统支持 ?tod 参数覆盖且不写入存储", () => {
  const { window, document, storage } = loadClassicScript("js/time-of-day.js", {
    window: { location: { pathname: "/culture.html", search: "?tod=dawn" } }
  });
  window.JiangchengTime.initialize();
  assert.equal(window.JiangchengTime.getMode(), "auto");
  assert.equal(window.JiangchengTime.getActual(), "dawn");
  assert.equal(document.documentElement.dataset.tod, "dawn");
  assert.equal(storage.has("jiangcheng-time-of-day"), false);
});

test("时段界面提供五个可访问选项并能回到 auto", () => {
  const switchElement = {
    dataset: {},
    children: [],
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    replaceChildren(...children) {
      this.children = children;
    }
  };
  const { window } = loadClassicScript("js/time-of-day.js", {
    document: {
      querySelector(selector) {
        return selector === "[data-tod-switch]" ? switchElement : null;
      },
      querySelectorAll(selector) {
        return selector === "[data-tod-switch]" ? [switchElement] : [];
      }
    }
  });
  window.JiangchengTime.initialize();
  assert.deepEqual(switchElement.children.map(button => button.dataset.mode), [
    "auto",
    "dawn",
    "day",
    "dusk",
    "night"
  ]);
  assert.equal(switchElement.children[0].attributes["aria-pressed"], "true");
  const autoButton = switchElement.children[0];
  window.JiangchengTime.setMode("dusk");
  assert.equal(switchElement.children[3].attributes["aria-pressed"], "true");
  autoButton.listeners.click();
  assert.equal(window.JiangchengTime.getMode(), "auto");
});

test("状态组件保持可播报语义并只替换内容", () => {
  const { window } = loadClassicScript("js/status.js");
  const status = window.JiangchengStatus;
  const title = { textContent: "" };
  const detail = { textContent: "" };
  const icon = { textContent: "" };
  const element = {
    dataset: {},
    hidden: false,
    querySelector(selector) {
      if (selector === "[data-status-title]") return title;
      if (selector === "[data-status-detail]") return detail;
      if (selector === "[data-status-icon]") return icon;
      return null;
    }
  };
  status.set(element, {
    state: "error",
    title: "暂时无法加载",
    detail: "可以重试或使用站内检索。"
  });
  assert.equal(element.dataset.state, "error");
  assert.equal(title.textContent, "暂时无法加载");
  assert.equal(detail.textContent, "可以重试或使用站内检索。");
  assert.equal(icon.textContent, "!");
  assert.equal(element.hidden, false);
  status.clear(element);
  assert.equal(element.hidden, true);
});

test("状态组件支持纯文本、图标和统一状态映射", () => {
  const { window } = loadClassicScript("js/status.js");
  const status = window.JiangchengStatus;
  const icon = { textContent: "" };
  const element = {
    dataset: {},
    hidden: false,
    textContent: "",
    querySelector(selector) {
      return selector === "[data-status-icon]" ? icon : null;
    }
  };
  status.set(element, { state: "ready", message: "共 5 处景点", icon: "✓" });
  assert.equal(element.dataset.state, "ready");
  assert.equal(element.textContent, "共 5 处景点");
  assert.equal(icon.textContent, "✓");
  assert.deepEqual(JSON.parse(JSON.stringify(status.icons)), {
    loading: "…",
    ready: "✓",
    empty: "○",
    error: "!",
    offline: "!",
    neutral: "○"
  });
});
