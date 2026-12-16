import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = relativePath => fs.readFileSync(path.join(projectRoot, relativePath), "utf8");

function createElement(extra = {}) {
  const listeners = new Map();
  const names = new Set();
  return {
    dataset: {},
    attributes: {},
    hidden: false,
    textContent: "",
    style: {
      setProperty(name, value) {
        this[name] = value;
      }
    },
    classList: {
      add: (...values) => values.forEach(value => names.add(value)),
      remove: (...values) => values.forEach(value => names.delete(value)),
      contains: value => names.has(value),
      toggle(value, force) {
        const enabled = force === undefined ? !names.has(value) : force;
        if (enabled) names.add(value);
        else names.delete(value);
        return enabled;
      }
    },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
    dispatch(type, event = {}) {
      listeners.get(type)?.({ type, preventDefault() {}, ...event });
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    getAttribute(name) {
      return this.attributes[name] ?? null;
    },
    contains() {
      return false;
    },
    querySelectorAll() {
      return [];
    },
    focus() {
      this.focused = true;
    },
    ...extra
  };
}

function loadScript(relativePath, options = {}) {
  const window = {
    CustomEvent: class CustomEvent {
      constructor(type, options = {}) {
        this.type = type;
        this.detail = options.detail;
      }
    }
  };
  window.window = window;
  Object.assign(window, options.windowExtras ?? {});
  const context = vm.createContext({
    window,
    console,
    Promise,
    setTimeout,
    clearTimeout,
    ...(options.globals ?? {})
  });
  vm.runInContext(read(relativePath), context, { filename: relativePath });
  return window;
}

function createCarousel(overrides = {}) {
  const events = [];
  const frameCallbacks = new Map();
  const storageValues = new Map(overrides.storageValues ?? []);
  const eventTarget = createElement({
    dispatchEvent(event) {
      events.push(event);
      this.dispatch(event.type, event);
    }
  });
  const motion = {
    reduced: () => overrides.reduced ?? false,
    onReduced: () => () => {},
    observeVisibility(element, listener) {
      motion.visibilityListener = listener;
      return () => {};
    },
    raf(owner, callback) {
      frameCallbacks.set(owner, callback);
      return {
        pause() {
          frameCallbacks.delete(owner);
        },
        resume() {
          frameCallbacks.set(owner, callback);
        },
        dispose() {
          frameCallbacks.delete(owner);
        }
      };
    }
  };
  const options = {
    root: createElement(),
    stage: createElement(),
    slides: Array.from({ length: 5 }, (_, index) => createElement({ index })),
    topics: Array.from({ length: 5 }, (_, index) => createElement({ index })),
    dots: Array.from({ length: 5 }, (_, index) => createElement({ index })),
    pin: createElement(),
    previousButton: createElement(),
    nextButton: createElement(),
    toggleButton: createElement(),
    position: createElement(),
    progress: createElement(),
    status: createElement(),
    error: createElement(),
    retryButton: createElement(),
    motion,
    storage: {
      getItem: key => storageValues.get(key) ?? null,
      setItem: (key, value) => storageValues.set(key, value),
      removeItem: key => storageValues.delete(key)
    },
    document: createElement({ hidden: false }),
    eventTarget,
    prepare: async index => index,
    ...overrides.options
  };
  const controller = loadScript("js/carousel.js").JiangchengCarousel.create(options);
  return {
    controller,
    events,
    storageValues,
    slides: options.slides,
    topics: options.topics,
    dots: options.dots,
    pin: options.pin,
    options,
    step(delta) {
      const callback = frameCallbacks.get("carousel");
      if (callback) callback(delta);
    }
  };
}

test("首页 HTML 提供五组完整主题且无脚本时全部可读", () => {
  const html = read("index.html");
  assert.equal((html.match(/<figure class="carousel-slide"/g) ?? []).length, 5);
  assert.equal((html.match(/<article class="hero-topic"/g) ?? []).length, 5);
  const indices = [...html.matchAll(/data-carousel-index="(\d)"/g)].map(match => Number(match[1]));
  assert.deepEqual(indices, [0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
  const blocks = [...html.matchAll(/<(?:figure class="carousel-slide"|article class="hero-topic")[\s\S]*?<\/(?:figure|article)>/g)];
  for (const block of blocks) {
    assert.doesNotMatch(block[0], /\shidden(?:=|\s|>)/);
    assert.doesNotMatch(block[0], /display\s*:\s*none/i);
  }
  for (const selector of [
    "data-carousel-previous",
    "data-carousel-next",
    "data-carousel-toggle",
    "data-carousel-dots",
    "data-carousel-position",
    "data-carousel-status",
    "data-carousel-error",
    "data-carousel-retry",
    "data-tod-switch",
    "data-river-scene",
    "data-scroll-story"
  ]) {
    assert.match(html, new RegExp(selector));
  }
  assert.match(html, /aria-roledescription="carousel"/);
  assert.match(html, /aria-live="off"/);
});

test("首页脚本顺序固定且引用实际存在的本地资源", () => {
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script defer src="([^"?]+)(?:\?[^"\s]+)?"><\/script>/g)].map(match => match[1]);
  assert.deepEqual(scripts, [
    "js/motion.js",
    "js/paper-texture.js",
    "js/time-of-day.js",
    "js/status.js",
    "js/carousel.js",
    "js/scene-adapter.js",
    "js/steam.js",
    "js/scroll-story.js",
    "js/view-transition.js"
  ]);
  assert.doesNotMatch(html, /<script[^>]+type="module"/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/);
  for (const match of html.matchAll(/(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)) {
    const target = match[1];
    if (/^(?:https?:|mailto:|data:)/.test(target)) continue;
    assert.ok(fs.existsSync(path.join(projectRoot, target)), target);
  }
  assert.doesNotMatch(html, /assets\/images\/bridge\.jpg/);
});

test("首页轮播使用无版本查询的本地资源，先读基础样式再读排版样式", () => {
  const html = read("index.html");
  const styles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(styles, ["css/site.css", "css/editorial.css", "css/showcase.css", "css/review-home.css"]);
  assert.equal(html.split('src="js/carousel.js"').length - 1, 1);
});

test("轮播初始化安排五张相纸的相对位置并同步当前主题", () => {
  const carousel = createCarousel();
  assert.equal(carousel.controller.getState().index, 0);
  assert.equal(carousel.controller.getState().phase, "holding");
  assert.deepEqual(carousel.slides.map(slide => slide.dataset.slot), ["0", "1", "2", "-2", "-1"]);
  assert.ok(carousel.slides.every(slide => !slide.hidden));
  assert.deepEqual(carousel.slides.map(slide => slide.getAttribute("aria-hidden")), ["false", "true", "true", "true", "true"]);
  assert.deepEqual(carousel.topics.map(topic => topic.hidden), [false, true, true, true, true]);
  assert.equal(carousel.options.position.textContent, "01 / 05");
  assert.equal(carousel.dots[0].attributes["aria-current"], "true");
  assert.equal(carousel.options.toggleButton.attributes["aria-pressed"], "true");
});

test("自动换图在停留结束后准备并原子提交下一组图文", async () => {
  const carousel = createCarousel();
  carousel.step(4999);
  assert.equal(carousel.controller.getState().phase, "holding");
  carousel.step(1);
  assert.equal(carousel.controller.getState().phase, "switching");
  assert.equal(carousel.controller.getState().candidate, 1);
  assert.equal(carousel.controller.getState().index, 0);
  await Promise.resolve();
  assert.equal(carousel.controller.getState().index, 1);
  assert.deepEqual(carousel.slides.map(slide => slide.dataset.slot), ["-1", "0", "1", "2", "-2"]);
  assert.deepEqual(carousel.topics.map(topic => topic.hidden), [true, false, true, true, true]);
  assert.equal(carousel.options.position.textContent, "02 / 05");
  assert.equal(carousel.dots[1].getAttribute("aria-current"), "true");
  carousel.step(399);
  assert.equal(carousel.controller.getState().phase, "switching");
  carousel.step(1);
  assert.equal(carousel.controller.getState().phase, "holding");
  assert.equal(carousel.events.at(-1).detail.index, 1);
  assert.equal(carousel.events.at(-1).detail.source, "auto");
});

test("连续二十次快速切换只有最新请求可以提交", async () => {
  const pending = [];
  const carousel = createCarousel({
    options: {
      prepare: () => new Promise(resolve => pending.push(resolve))
    }
  });
  for (let request = 0; request < 20; request += 1) {
    carousel.controller.request(request % 4 + 1, "manual");
  }
  assert.equal(pending.length, 20);
  for (let request = 0; request < 19; request += 1) pending[request]();
  await Promise.resolve();
  assert.equal(carousel.controller.getState().index, 0);
  assert.equal(carousel.controller.getState().candidate, 4);
  pending[19](4);
  await Promise.resolve();
  carousel.step(300);
  assert.equal(carousel.controller.getState().index, 4);
  assert.equal(carousel.events.length, 1);
  assert.equal(carousel.events[0].detail.index, 4);
});

test("临时暂停原因叠加且显式暂停优先", () => {
  const carousel = createCarousel();
  carousel.controller.addCause("hover");
  carousel.controller.addCause("focus");
  carousel.step(6000);
  assert.equal(carousel.controller.getState().phase, "holding");
  carousel.controller.removeCause("hover");
  carousel.step(6000);
  assert.equal(carousel.controller.getState().phase, "holding");
  carousel.controller.removeCause("focus");
  carousel.step(5000);
  assert.equal(carousel.controller.getState().candidate, 1);

  const paused = createCarousel({ storageValues: [["jiangcheng-carousel-autoplay", "off"]] });
  paused.step(10000);
  assert.equal(paused.controller.getState().phase, "holding");
  assert.equal(paused.options.toggleButton.attributes["aria-pressed"], "false");
  paused.controller.setIntent(true);
  assert.equal(paused.storageValues.get("jiangcheng-carousel-autoplay"), "on");
});

test("切换中暂停会完成当前切换而不会启动下一轮", async () => {
  const carousel = createCarousel();
  carousel.controller.request(2, "manual");
  await Promise.resolve();
  carousel.step(100);
  carousel.controller.addCause("hidden");
  carousel.step(500);
  assert.equal(carousel.controller.getState().index, 2);
  assert.equal(carousel.controller.getState().phase, "holding");
  carousel.step(10000);
  assert.equal(carousel.controller.getState().index, 2);
});

test("悬停或聚焦发生在切换段时先完成切换再暂停下一轮", async () => {
  for (const cause of ["hover", "focus", "touch"]) {
    const carousel = createCarousel();
    carousel.controller.request(2, "manual");
    await Promise.resolve();
    carousel.step(100);
    carousel.controller.addCause(cause);
    carousel.step(500);
    assert.equal(carousel.controller.getState().index, 2, cause);
    assert.equal(carousel.controller.getState().phase, "holding", cause);
    carousel.step(10000);
    assert.equal(carousel.controller.getState().index, 2, cause);
  }
});

test("候选图片失败保留完整当前组并可重试", async () => {
  let attempts = 0;
  const carousel = createCarousel({
    options: {
      prepare: async index => {
        attempts += 1;
        if (attempts === 1) throw new Error("decode failed");
        return index;
      }
    }
  });
  carousel.controller.request(3, "manual");
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(carousel.controller.getState().index, 0);
  assert.equal(carousel.controller.getState().failedIndex, 3);
  assert.equal(carousel.options.error.hidden, false);
  assert.equal(carousel.slides[0].dataset.slot, "0");
  assert.equal(carousel.slides[3].getAttribute("aria-hidden"), "true");
  carousel.step(10000);
  assert.equal(carousel.controller.getState().index, 0);
  carousel.options.retryButton.dispatch("click");
  await Promise.resolve();
  carousel.step(300);
  assert.equal(carousel.controller.getState().index, 3);
  assert.equal(carousel.options.error.hidden, true);
});

test("候选超时不会提交未就绪图文", async () => {
  const carousel = createCarousel({
    options: {
      prepare: () => new Promise(() => {})
    }
  });
  carousel.controller.request(2, "manual");
  await Promise.resolve();
  carousel.step(2000);
  assert.equal(carousel.controller.getState().index, 0);
  assert.equal(carousel.controller.getState().phase, "holding");
  assert.equal(carousel.controller.getState().failedIndex, 2);
  assert.equal(carousel.slides[0].dataset.slot, "0");
  assert.equal(carousel.slides[2].getAttribute("aria-hidden"), "true");
  assert.equal(carousel.options.error.hidden, false);
});

test("隐藏时立即收敛为完整图文且恢复后不续播候选", async () => {
  const carousel = createCarousel();
  carousel.controller.request(3, "manual");
  await Promise.resolve();
  carousel.controller.addCause("hidden");
  assert.equal(carousel.controller.getState().index, 3);
  assert.equal(carousel.controller.getState().phase, "holding");
  assert.deepEqual(carousel.slides.map(slide => slide.dataset.slot), ["2", "-2", "-1", "0", "1"]);
  carousel.controller.removeCause("hidden");
  carousel.step(4999);
  assert.equal(carousel.controller.getState().phase, "holding");
  carousel.step(1);
  assert.equal(carousel.controller.getState().candidate, 4);
});

test("播放按钮明确开启时豁免自身焦点但不移除其他原因", () => {
  const carousel = createCarousel({ storageValues: [["jiangcheng-carousel-autoplay", "off"]] });
  carousel.options.root.dispatch("focusin", { target: carousel.options.toggleButton });
  carousel.options.toggleButton.dispatch("click");
  carousel.controller.addCause("hover");
  carousel.step(6000);
  assert.equal(carousel.controller.getState().phase, "holding");
  assert.equal(carousel.controller.getState().intent, true);
  carousel.controller.removeCause("hover");
  carousel.step(5000);
  assert.equal(carousel.controller.getState().candidate, 1);
});

test("减少动态默认停播且就绪后直接切换焦点", async () => {
  const carousel = createCarousel({ reduced: true });
  assert.equal(carousel.controller.getState().intent, false);
  carousel.step(10000);
  assert.equal(carousel.controller.getState().phase, "holding");
  carousel.controller.setIntent(true);
  assert.equal(carousel.storageValues.get("jiangcheng-carousel-reduced-opt-in"), "yes");
  carousel.controller.request(1, "manual");
  await Promise.resolve();
  assert.equal(carousel.slides[1].dataset.slot, "0");
  assert.equal(carousel.options.root.dataset.transition, "static");
  assert.equal(carousel.controller.getState().index, 1);
  assert.equal(carousel.controller.getState().phase, "holding");
});

test("手动切换重置停留时间但不改变自动播放意图", async () => {
  const carousel = createCarousel();
  carousel.step(2400);
  carousel.controller.request(4, "manual");
  await Promise.resolve();
  carousel.step(600);
  assert.equal(carousel.controller.getState().index, 4);
  assert.equal(carousel.controller.getState().intent, true);
  carousel.step(4999);
  assert.equal(carousel.controller.getState().phase, "holding");
  carousel.step(1);
  assert.equal(carousel.controller.getState().candidate, 0);
});

test("场景适配器提供五组预设并遵守滚动、时段和减少动态优先级", () => {
  const events = [];
  const root = createElement();
  const eventTarget = createElement({
    dispatchEvent(event) {
      events.push(event);
      this.dispatch(event.type, event);
    }
  });
  let now = 1000;
  const time = {
    mode: "auto",
    getMode: () => time.mode,
    getActual: () => "day"
  };
  const adapter = loadScript("js/scene-adapter.js").JiangchengScene.create({
    root,
    eventTarget,
    time,
    reduced: () => false,
    now: () => now
  });
  assert.equal(adapter.getPresets().length, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(adapter.getPresets().map(preset => preset.index))), [0, 1, 2, 3, 4]);
  for (const preset of adapter.getPresets()) {
    assert.ok(preset.tod && preset.camera && preset.ripple && preset.boat);
  }

  eventTarget.dispatch("jiangcheng:carousel-change", { detail: { index: 2, source: "auto" } });
  assert.equal(adapter.getState().cameraOwner, "carousel-static");
  assert.equal(adapter.getState().camera.x, adapter.getPresets()[0].camera.x);
  assert.equal(adapter.getState().boat.x, adapter.getPresets()[0].boat.x);

  eventTarget.dispatch("jiangcheng:carousel-change", { detail: { index: 2, source: "manual" } });
  assert.equal(adapter.getState().cameraOwner, "carousel");
  assert.deepEqual(adapter.getState().camera, adapter.getPresets()[2].camera);

  adapter.setScrollProgress(0.6);
  now += 100;
  eventTarget.dispatch("jiangcheng:carousel-change", { detail: { index: 4, source: "manual" } });
  assert.equal(adapter.getState().cameraOwner, "scroll");
  assert.equal(adapter.getState().index, 4);

  adapter.setScrollProgress(0.2, false);
  assert.equal(adapter.getState().cameraOwner, "scroll");

  time.mode = "night";
  eventTarget.dispatch("jiangcheng:time-change", { detail: { mode: "night", actual: "night" } });
  assert.equal(adapter.getState().tod, "night");
  assert.equal(root.dataset.tod, "night");
  time.mode = "auto";
  eventTarget.dispatch("jiangcheng:time-change", { detail: { mode: "auto", actual: "day" } });
  assert.equal(adapter.getState().tod, "dawn");

  adapter.setReduced(true);
  const still = adapter.getState();
  now += 2000;
  eventTarget.dispatch("jiangcheng:carousel-change", { detail: { index: 1, source: "manual" } });
  assert.equal(adapter.getState().cameraOwner, "static");
  assert.equal(adapter.getState().rippleActive, false);
  assert.deepEqual(adapter.getState().camera, still.camera);
  assert.deepEqual(adapter.getState().boat, still.boat);
  assert.ok(events.some(event => event.type === "jiangcheng:scene-state"));
});

test("场景适配器允许未来渲染器接入并可释放", () => {
  const root = createElement();
  const eventTarget = createElement({ dispatchEvent() {} });
  const rendered = [];
  const adapter = loadScript("js/scene-adapter.js").JiangchengScene.create({
    root,
    eventTarget,
    reduced: () => false
  });
  const renderer = {
    render: state => rendered.push(state),
    dispose() {
      renderer.disposed = true;
    }
  };
  adapter.registerRenderer(renderer);
  const initialRenderCount = rendered.length;
  eventTarget.dispatch("jiangcheng:carousel-change", { detail: { index: 3, source: "manual" } });
  assert.equal(rendered.length, initialRenderCount + 1);
  assert.equal(rendered[0].renderer, "external");
  adapter.dispose();
  assert.equal(renderer.disposed, true);
});

test("滚动叙事状态把进度限制在有效范围并提供二维镜头", () => {
  const story = loadScript("js/scroll-story.js").JiangchengScroll;
  assert.deepEqual(JSON.parse(JSON.stringify(story.computeScrollState(-2, 900))), {
    progress: 0,
    cameraY: 0,
    cameraScale: 1,
    parallaxFar: 0,
    parallaxNear: 0
  });
  const middle = story.computeScrollState(0.5, 900);
  assert.equal(middle.progress, 0.5);
  assert.ok(middle.cameraY > 0 && middle.cameraScale < 1);
  assert.ok(middle.parallaxNear > middle.parallaxFar);
  const end = story.computeScrollState(4, 900);
  assert.equal(end.progress, 1);
  assert.equal(end.cameraScale, 0.86);
});

test("首页包含长卷、票根卡、事实条、四个地图标记和按需立体江景", () => {
  const html = read("index.html");
  assert.match(html, /class="[^"]*river-route[^"]*"/);
  for (const chapter of ["rivers", "scenery", "food", "culture"]) {
    assert.match(html, new RegExp(`data-scroll-chapter="${chapter}"`));
  }
  assert.equal((html.match(/class="chapter ticket-card"/g) ?? []).length, 3);
  const targets = [...html.matchAll(/data-river-stop="([^"]+)"/g)].map(match => match[1]);
  assert.equal(targets.length, 4);
  assert.equal(new Set(targets).size, 4);
  assert.deepEqual([...html.matchAll(/data-atlas-pin="([^"]+)"/g)].map(match => match[1]), targets);
  const preview = html.match(/<details class="river-preview" data-model-opt-in>[\s\S]*?<\/details>/)?.[0] ?? "";
  assert.match(preview, /<summary>看一眼立体江景<\/summary>/);
  assert.match(preview, /data-model-slot="river"/);
  assert.match(preview, /data-pointer-parallax="true"/);
  assert.match(html, /data-fact-count="5"/);
  assert.match(html, /data-fact-count="3"/);
  assert.match(html, /class="scene-boat"/);
  assert.match(html, /assets\/illustrations\/paper-boat\.svg/);
  assert.match(html, /assets\/illustrations\/rivers-legible\.svg/);
});

test("河流派生图保留大字号地名并移除重复免责小字", () => {
  const svg = read("assets/illustrations/rivers-legible.svg");
  assert.match(svg, /width="800" height="500"/);
  assert.match(svg, /font-size="46"/);
  assert.doesNotMatch(svg, /地理示意/);
  assert.doesNotMatch(svg, /RIVER ATLAS/);
});

test("纸船是带可访问标题的独立本地 SVG", () => {
  const svg = read("assets/illustrations/paper-boat.svg");
  assert.match(svg, /<title id="paper-boat-title">/);
  assert.match(svg, /viewBox=/);
  assert.doesNotMatch(svg, /(?:href|src)="https?:/);
});

test("无脚本时保留五组内容并隐藏无效轮播控件", () => {
  const html = read("index.html");
  assert.match(html, /<html lang="zh-CN" class="no-js">/);
  assert.match(html, /class="carousel-controls"/);
  assert.match(html, /class="carousel-dots"/);
  assert.match(read("js/carousel.js"), /classList\.remove\("no-js"\)/);
});

test("首页在首屏绘制前切换 no-js 降级类", () => {
  const html = read("index.html");
  assert.match(html, /<script src="js\/boot\.js"><\/script>\s*<link rel="icon"/);
  assert.match(read("js/boot.js"), /classList\.remove\("no-js"\)/);
});

test("无脚本时首页长卷章节和印章直接处于完整可见状态", () => {
  const css = read("css/site.css");
  assert.match(css, /\.no-js \.route-stop\s*\{[^}]*opacity:\s*1/);
  assert.match(css, /\.no-js \.chapter-stamp\s*\{[^}]*opacity:\s*1/);
  assert.match(css, /\.no-js \.scene-ripple\s*\{[^}]*display:\s*none/);
});

test("磁吸偏移不超过六像素且离开后归零", () => {
  const story = loadScript("js/scroll-story.js").JiangchengScroll;
  assert.deepEqual(JSON.parse(JSON.stringify(story.computeMagnetOffset(300, 300, 100, 50, 100, 50))), { x: 0, y: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(story.computeMagnetOffset(101, 51, 100, 50, 100, 50))), { x: 0, y: 0 });
  const inside = story.computeMagnetOffset(130, 50, 100, 50, 100, 50);
  assert.ok(inside.x > 0);
  assert.equal(inside.y, 0);
  assert.ok(Math.hypot(inside.x, inside.y) <= 6.0001);
  const edge = story.computeMagnetOffset(180, 50, 100, 50, 100, 50);
  assert.equal(edge.x, 6);
  assert.equal(edge.y, 0);
  const diagonal = story.computeMagnetOffset(140, 90, 100, 50, 100, 50);
  assert.ok(Math.hypot(diagonal.x, diagonal.y) <= 6.0001);
});

test("事实计数只使用 HTML 中的既有数字", () => {
  const story = loadScript("js/scroll-story.js").JiangchengScroll;
  assert.equal(story.formatFactCount(0, "处"), "0 处");
  assert.equal(story.formatFactCount(5, "处"), "5 处");
  assert.equal(story.formatFactCount(3, "道"), "3 道");
});

test("首页印章按落章时序进入并提供可清理的油墨状态", () => {
  const story = loadScript("js/scroll-story.js").JiangchengScroll;
  assert.equal(story.stampDuration(), 900);
  assert.equal(story.stampDelay(0), 0);
  assert.equal(story.stampDelay(1), 120);
  assert.equal(story.stampDelay(3), 360);
  assert.equal(story.stampDelay(4), 480);
  assert.equal(story.stampScale(0), 1.6);
  assert.equal(story.stampScale(0.2), 1);
  assert.equal(story.stampInk(0), 0);
  assert.equal(story.stampInk(0.2), 0);
  assert.equal(story.stampInk(0.3), 1);
  assert.equal(story.stampInk(1), 1);
  assert.equal(story.stampRotation(1), -6);
});

test("无脚本时首幕与手记入口保留，未加载的轮播按钮不显示", () => {
  const html = read("index.html");
  const css = read("css/showcase.css");
  assert.match(css, /\.no-js \.showcase-home \.carousel-controls\s*\{ display: none; \}/);
  assert.match(html, /<figure[^>]*data-carousel-index="0"[^>]*data-slot="0"[\s\S]*?fetchpriority="high"/);
  assert.match(html, /href="#explore"/);
  assert.equal((html.match(/data-carousel-topic/g) ?? []).length, 5);
});

test("相纸点击沿用主题切换并同步图钉和场景事件", async () => {
  const carousel = createCarousel();
  assert.equal(carousel.pin.dataset.state, "current");
  assert.equal(carousel.pin.dataset.currentIndex, "0");

  carousel.options.stage.dispatch("click", { target: { closest: () => carousel.slides[1] } });
  assert.equal(carousel.options.root.dataset.transition, "preparing");
  assert.equal(carousel.pin.dataset.state, "preparing");
  await Promise.resolve();

  assert.equal(carousel.slides[1].dataset.slot, "0");
  assert.equal(carousel.topics[1].hidden, false);
  assert.equal(carousel.events.at(-1).detail.source, "manual");
  assert.equal(carousel.pin.dataset.state, "moving");
  assert.equal(carousel.pin.dataset.currentIndex, "1");

  carousel.step(400);
  assert.equal(carousel.pin.dataset.state, "current");
});

test("触摸取消清除滑动起点并独立解除触摸暂停", () => {
  const carousel = createCarousel();
  const { root } = carousel.options;
  root.dispatch("pointerdown", { pointerType: "touch", pointerId: 1, clientX: 200, clientY: 50 });
  assert.ok(carousel.controller.getState().causes.includes("touch"));
  root.dispatch("pointercancel", { pointerId: 1 });
  root.dispatch("pointerup", { pointerId: 1, clientX: 80, clientY: 50 });
  assert.equal(carousel.controller.getState().candidate, null);
  assert.ok(!carousel.controller.getState().causes.includes("touch"));
});

test("全幅首屏的叠字区可横滑，链接起手不拦截", async () => {
  const gestureTarget = createElement();
  const carousel = createCarousel({ options: { gestureTarget } });
  gestureTarget.dispatch("pointerdown", { pointerType: "touch", pointerId: 1, clientX: 210, clientY: 120,
    target: { closest: () => ({ tagName: "A" }) } });
  gestureTarget.dispatch("pointerup", { pointerId: 1, clientX: 90, clientY: 121 });
  assert.equal(carousel.controller.getState().candidate, null);
  gestureTarget.dispatch("pointerdown", { pointerType: "touch", pointerId: 2, clientX: 210, clientY: 120,
    target: { closest: () => null } });
  gestureTarget.dispatch("pointerup", { pointerId: 2, clientX: 90, clientY: 121 });
  await Promise.resolve();
  assert.equal(carousel.controller.getState().index, 1);
});

test("片轨与下方底片卡提供悬停和聚焦状态钩子", () => {
  const html = read("index.html");
  assert.match(html, /class="carousel-controls" data-carousel-hover/);
  assert.match(html, /data-carousel-progress role="progressbar"/);
  assert.equal((html.match(/data-ticket-card/g) ?? []).length, 3);
  assert.equal((html.match(/data-ticket-link/g) ?? []).length, 3);

  const story = loadScript("js/scroll-story.js").JiangchengScroll;
  const card = createElement();
  story.bindTicketCards([card]);
  assert.equal(card.dataset.ticketState, "idle");
  card.dispatch("pointerenter", { pointerType: "mouse" });
  assert.equal(card.dataset.ticketState, "hover");
  card.dispatch("focusin");
  assert.equal(card.dataset.ticketState, "focus");
  card.dispatch("pointerleave");
  assert.equal(card.dataset.ticketState, "focus");
  card.dispatch("focusout");
  assert.equal(card.dataset.ticketState, "idle");
});

test("长卷站点可点击且两江空间导航指向既有内容", () => {
  const html = read("index.html");
  const stops = [...html.matchAll(/<a class="route-stop"[^>]*href="([^"]+)"[^>]*data-scroll-chapter="([^"]+)"/g)];
  assert.deepEqual(stops.map(match => match[2]), ["rivers", "scenery", "food", "culture"]);

  const navigation = html.match(/<nav class="river-spatial-nav"[\s\S]*?<\/nav>/)?.[0] ?? "";
  const links = [...navigation.matchAll(/<a[^>]*href="([^"]+)"[^>]*data-river="([^"]+)"/g)];
  assert.ok(links.length >= 3);
  assert.deepEqual([...new Set(links.map(match => match[2]))].sort(), ["han", "yangtze"]);

  for (const target of [...stops.map(match => match[1]), ...links.map(match => match[1])]) {
    const [file, fragment] = target.split("#");
    assert.ok(fs.existsSync(path.join(projectRoot, file)), target);
    if (fragment) assert.match(read(file), new RegExp(`id="${fragment}"`), target);
  }
});

test("相纸和说明文字由相邻结构保证间距", () => {
  const html = read("index.html");
  assert.equal((html.match(/<div class="carousel-photo" data-carousel-photo>/g) ?? []).length, 5);
  assert.equal((html.match(/<figcaption class="carousel-caption" data-carousel-caption data-preview-title="[^"]+">/g) ?? []).length, 5);
  assert.match(html, /<div class="carousel-photo" data-carousel-photo>[\s\S]*?<\/div>\s*<figcaption class="carousel-caption" data-carousel-caption\b/);
});

test("指针视差随位置变化且保持有界", () => {
  const story = loadScript("js/scroll-story.js").JiangchengScroll;
  assert.deepEqual(JSON.parse(JSON.stringify(story.computePointerParallax(200, 100, 400, 200, 12))), { x: 0, y: 0 });
  const right = story.computePointerParallax(400, 100, 400, 200, 12);
  const lower = story.computePointerParallax(200, 200, 400, 200, 12);
  assert.equal(right.x, 12);
  assert.equal(right.y, 0);
  assert.equal(lower.x, 0);
  assert.equal(lower.y, 12);
  const outside = story.computePointerParallax(900, -400, 400, 200, 12);
  assert.ok(Math.hypot(outside.x, outside.y) <= 12.0001);
  assert.match(read("index.html"), /data-pointer-parallax="true"/);
});

test("墨点光标仅在鼠标且未减少动态时启用", () => {
  const story = loadScript("js/scroll-story.js").JiangchengScroll;
  assert.equal(story.pointerEffectsEnabled({ pointerType: "mouse", reduced: false, keyboard: false }), true);
  assert.equal(story.pointerEffectsEnabled({ pointerType: "touch", reduced: false, keyboard: false }), false);
  assert.equal(story.pointerEffectsEnabled({ pointerType: "pen", reduced: false, keyboard: false }), false);
  assert.equal(story.pointerEffectsEnabled({ pointerType: "mouse", reduced: true, keyboard: false }), false);
  assert.equal(story.pointerEffectsEnabled({ pointerType: "mouse", reduced: false, keyboard: true }), false);
  assert.match(read("index.html"), /<span class="ink-cursor" data-ink-cursor data-state="idle" aria-hidden="true"><\/span>/);
});

test("纸船沿滚动路径连续移动并以冲量和阻尼回到静止", () => {
  const scene = loadScript("js/scene-adapter.js").JiangchengScene;
  const anchor = { x: 50, y: 50 };
  const start = scene.computeBoatPath(0, anchor);
  const middle = scene.computeBoatPath(0.5, anchor);
  const end = scene.computeBoatPath(1, anchor);
  assert.deepEqual(JSON.parse(JSON.stringify(start)), { x: 50, y: 50, rotation: 0 });
  assert.notDeepEqual(JSON.parse(JSON.stringify(middle)), JSON.parse(JSON.stringify(start)));
  assert.notDeepEqual(JSON.parse(JSON.stringify(end)), JSON.parse(JSON.stringify(middle)));

  const motion = scene.createBoatMotion();
  scene.applyRippleImpulse(motion, 1, 0, 1);
  assert.ok(motion.vx > 0);
  for (let frame = 0; frame < 240; frame += 1) scene.stepBoatMotion(motion, 16);
  assert.deepEqual(JSON.parse(JSON.stringify(motion)), { x: 0, y: 0, vx: 0, vy: 0 });
});

test("减少动态时纸船不随滚动或指针移动", () => {
  const root = createElement();
  const adapter = loadScript("js/scene-adapter.js").JiangchengScene.create({
    root,
    eventTarget: createElement({ dispatchEvent() {} }),
    reduced: () => true
  });
  const initial = adapter.getState().boat;
  adapter.setScrollProgress(0.7);
  assert.deepEqual(adapter.getState().boat, initial);
  assert.equal(adapter.addRippleImpulse(20, 20, 1), false);
  assert.deepEqual(adapter.getState().boat, initial);
});

test("纸船冲量沉降后涟漪状态回到 idle", () => {
  const root = createElement();
  const frames = [];
  const adapter = loadScript("js/scene-adapter.js").JiangchengScene.create({
    root,
    eventTarget: createElement({ dispatchEvent() {} }),
    reduced: () => false,
    motion: {
      raf(owner, callback) {
        const handle = { owner, callback, paused: false, pause() { this.paused = true; }, resume() { this.paused = false; }, dispose() { this.disposed = true; } };
        frames.push(handle);
        return handle;
      }
    }
  });
  assert.equal(adapter.addRippleImpulse(1, 0, 1), true);
  assert.equal(adapter.getState().rippleActive, true);
  assert.equal(root.dataset.ripple, "active");
  const handle = frames.shift();
  for (let frame = 0; frame < 400 && !handle.disposed; frame += 1) {
    handle.callback(16);
  }
  assert.equal(adapter.getState().rippleActive, false);
  assert.equal(root.dataset.ripple, "idle");
});

test("减少动态或无 IntersectionObserver 时章节和印章立即完成", () => {
  for (const options of [{ reduced: true, observerAvailable: true }, { reduced: false, observerAvailable: false }]) {
    const chapters = Array.from({ length: 4 }, () => createElement());
    const stamps = Array.from({ length: 4 }, () => createElement());
    const facts = [createElement({ dataset: { factCount: "5", factUnit: "处" } }), createElement({ dataset: { factCount: "3", factUnit: "道" } })];
    const root = createElement({
      offsetHeight: 2000,
      offsetTop: 100,
      querySelectorAll(selector) {
        if (selector === "[data-scroll-chapter]") return chapters;
        if (selector === ".chapter-stamp") return stamps;
        if (selector === "[data-fact-count]") return facts;
        return [];
      }
    });
    const scene = { setScrollProgress() {}, setReduced() {} };
    const motion = {
      reduced: () => options.reduced,
      observeOnce() {
        throw new Error("immediate mode must not observe");
      },
      raf() {
        throw new Error("immediate mode must not animate");
      },
      onReduced: () => () => {}
    };
    const document = {
      querySelector: selector => selector === "[data-scroll-story]" ? root : null,
      querySelectorAll: () => [],
      addEventListener() {}
    };
    loadScript("js/scroll-story.js", {
      windowExtras: {
        JiangchengScene: { instance: scene },
        JiangchengMotion: motion,
        IntersectionObserver: options.observerAvailable ? class IntersectionObserver {} : undefined,
        innerHeight: 900,
        scrollY: 0,
        addEventListener() {},
        requestAnimationFrame() {}
      },
      globals: { document }
    });
    assert.ok(chapters.every(chapter => chapter.classList.contains("is-entered")));
    assert.ok(stamps.every(stamp => stamp.classList.contains("is-stamped")));
    assert.ok(stamps.every(stamp => stamp.dataset.ink === "settled"));
    assert.deepEqual(facts.map(fact => fact.textContent), ["5 处", "3 道"]);
  }
});

test("场景适配器公开完整二维降级和 WebGL 接入契约", () => {
  const scene = loadScript("js/scene-adapter.js").JiangchengScene;
  const contract = scene.getContract();
  assert.equal(contract.fallback.renderer, "2d");
  assert.equal(contract.fallback.complete, true);
  assert.deepEqual(JSON.parse(JSON.stringify(contract.fallback.layers)), ["scene-map", "scene-light", "scene-ripple", "scene-boat"]);
  assert.deepEqual(JSON.parse(JSON.stringify(contract.fallback.events)), [
    "jiangcheng:carousel-change",
    "jiangcheng:time-change",
    "jiangcheng:scene-state"
  ]);
  assert.equal(contract.webgl.status, "implemented");
  assert.equal(contract.webgl.mount, "[data-model-slot=\"river\"]");
  assert.equal(contract.webgl.preserve, "[data-river-scene]");
  assert.deepEqual(JSON.parse(JSON.stringify(contract.webgl.renderer)), { render: "render(snapshot)", dispose: "dispose()" });
  assert.deepEqual(JSON.parse(JSON.stringify(contract.webgl.lifecycle)), ["init", "render", "pause", "resume", "dispose"]);
  assert.equal(contract.webgl.fallback.renderer, "2d");
  assert.ok(contract.webgl.snapshotFields.includes("camera"));
  assert.ok(contract.webgl.snapshotFields.includes("boat"));
});

test("纸船 SVG 暴露船体、帆和旗的独立运动图层", () => {
  const svg = read("assets/illustrations/paper-boat.svg");
  assert.match(svg, /data-boat-part="hull"/);
  assert.match(svg, /data-boat-part="sail"/);
  assert.match(svg, /data-boat-part="flag"/);
  assert.match(svg, /aria-labelledby="paper-boat-title"/);
  assert.match(svg, /<title id="paper-boat-title">/);
});

test("首页印章使用油墨滤镜并在落章完成后移除", () => {
  const html = read("index.html");
  assert.match(html, /<svg class="stamp-ink-filter"[^>]*aria-hidden="true"/);
  assert.match(html, /<feTurbulence/);
  assert.match(html, /<feDisplacementMap/);
  const script = read("js/scroll-story.js");
  assert.match(script, /style\.filter\s*=\s*"url\(#stamp-ink-filter\)"/);
  assert.match(script, /style\.removeProperty\("filter"\)/);
});

test("首页晨雾实际挂载且只在晨时段显示", () => {
  const html = read("index.html");
  assert.match(html, /<canvas class="steam-canvas scene-mist" data-mist aria-hidden="true" hidden>/);
  assert.match(html, /<script defer src="js\/steam\.js"><\/script>/);
  const css = read("css/site.css");
  assert.match(css, /\.scene-mist\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\[data-tod="dawn"\][^{]*\.scene-mist/);
});

test("五幕使用宽幅本地图，只有首幕在首屏同步请求", () => {
  const html = read("index.html");
  const pictures = [...html.matchAll(/<div class="carousel-photo" data-carousel-photo><picture>([\s\S]*?)<\/picture><\/div>/g)]
    .map(match => match[1]);
  assert.equal(pictures.length, 5);
  const chapters = ["blue-hour", "bridge", "eastlake", "bund", "breakfast"];
  pictures.forEach((picture, index) => {
    const prefix = `assets/images/showcase/wuhan-${chapters[index]}`;
    assert.match(picture, /media="\(max-width: 760px\)"[^>]*sizes="100vw"/);
    assert.match(picture, /type="image\/avif" media="\(min-width: 1101px\)"/);
    assert.ok(picture.includes(`${prefix}-1536.avif`));
    for (const width of [760, 1100, 1536]) {
      const file = `${prefix}-${width}.webp`;
      assert.ok(picture.includes(`${file} ${width}w`), file);
      assert.ok(fs.existsSync(path.join(projectRoot, file)), file);
    }
    if (index === 0) {
      assert.match(picture, /fetchpriority="high"/);
      assert.doesNotMatch(picture, /data-srcset=/);
    } else {
      assert.match(picture, /src="data:image\/gif/);
      assert.match(picture, /data-srcset="/);
      assert.ok(picture.includes(`data-src="${prefix}-760.webp"`));
    }
  });
});

test("减少动态时先开启再暂停，刷新不能擅自重启播放", () => {
  const first = createCarousel({ reduced: true });
  first.controller.setIntent(true);
  first.controller.setIntent(false);
  const next = createCarousel({ reduced: true, storageValues: [...first.storageValues] });
  assert.equal(next.controller.getState().intent, false);
});

test("解码中离屏不误报坏图，返回后仍可自动播放", async () => {
  const carousel = createCarousel();
  carousel.step(5000);
  carousel.controller.addCause("outOfView");
  await Promise.resolve();
  assert.equal(carousel.controller.getState().failedIndex, null);
  assert.equal(carousel.options.error.hidden, true);
  carousel.controller.removeCause("outOfView");
  carousel.step(5000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(carousel.controller.getState().index, 1);
});

test("图注链接获得键盘焦点时不会因轮播被隐藏", async () => {
  const carousel = createCarousel();
  carousel.topics[0].dispatch("focusin");
  carousel.step(5500);
  assert.equal(carousel.controller.getState().candidate, null);
  carousel.topics[0].dispatch("focusout");
  carousel.step(5000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(carousel.controller.getState().index, 1);
});

test("快按两次下一张以待显示目标为基准，存储不可用时仍能切换", async () => {
  const carousel = createCarousel({ options: { storage: undefined } });
  carousel.options.nextButton.dispatch("click");
  carousel.options.nextButton.dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(carousel.controller.getState().index, 2);
  assert.equal(carousel.events.length, 1);
  carousel.controller.setIntent(false);
  assert.equal(carousel.controller.getState().intent, false);
});
