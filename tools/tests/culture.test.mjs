import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const html = fs.readFileSync(path.join(projectRoot, "culture.html"), "utf8");

test("拾忆页保留原有锚点并提供影像档案", () => {
  for (const id of ["rivers", "bridge", "street-life", "sources", "archive", "source-geography", "source-bridge", "source-hubei", "source-breakfast", "source-ferry"]) {
    assert.equal((html.match(new RegExp(`id=["']${id}["']`, "g")) || []).length, 1, id);
  }
  assert.match(html, /<video controls playsinline preload="none"/);
  assert.match(html, /type="video\/mp4"/);
  assert.match(html, /type="video\/webm"/);
  assert.match(html, /data-player-play/);
  assert.match(html, /data-player-seek/);
  assert.match(html, /data-player-fullscreen/);
  assert.match(html, /无声影像/);
});

test("来源按类别折叠且保留媒体署名", () => {
  const sourceSection = html.slice(html.indexOf('<section class="sources"'));
  assert.equal((sourceSection.match(/<ul>/g) || []).length, 3);
  assert.equal((sourceSection.match(/<\/ul>/g) || []).length, 3);
  assert.match(sourceSection, /武汉长江大桥 AI 创作示意[\s\S]*武汉热干面 AI 创作示意[\s\S]*武昌与汉阳夜景延时[\s\S]*<\/ul>/);
  assert.match(sourceSection, /CC BY-SA 4\.0/);
});

test("阅读进度脚本同步目录、来源展开和桥桁架阶段", () => {
  const source = fs.readFileSync(path.join(projectRoot, "js/reading-progress.js"), "utf8");
  const listeners = new Map();
  const progress = {
    value: "",
    classList: { toggle(name, value) { this[name] = value; } },
    setAttribute(name, value) { this[name] = value; }
  };
  const links = [
    { hash: "#rivers", classList: { toggle(name, value) { this[name] = value; } } },
    { hash: "#bridge", classList: { toggle(name, value) { this[name] = value; } } }
  ];
  const sections = [
    { id: "rivers", getBoundingClientRect: () => ({ top: 20 }) },
    { id: "bridge", getBoundingClientRect: () => ({ top: 500 }) }
  ];
  const sourceDetails = { open: false };
  const sourceTarget = { scrollIntoView(options) { this.options = options; } };
  const bridge = { getBoundingClientRect: () => ({ top: 520, height: 600 }) };
  const stages = [1, 2, 3].map(stage => ({ dataset: { trussStage: String(stage) }, classList: { toggle(name, value) { this[name] = value; } } }));
  const timelineItems = [1, 2, 3].map(stage => ({ classList: { toggle(name, value) { this[name] = value; } } }));
  const document = {
    querySelector(selector) {
      if (selector === "[data-reading-progress]") return progress;
      if (selector === "#sources-details") return sourceDetails;
      if (selector === "#bridge") return bridge;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === ".contents a") return links;
      if (selector === ".contents a[href^='#']") return links;
      if (selector === "main section[id]") return sections;
      if (selector === "[data-truss-stage]") return stages;
      if (selector === "[data-bridge-timeline] > li") return timelineItems;
      return [];
    },
    addEventListener(type, listener) { listeners.set(type, listener); },
    documentElement: { scrollHeight: 2000, clientHeight: 800 },
    getElementById(id) { return id === "source-geography" ? sourceTarget : null; }
  };
  const window = {
    document,
    location: { hash: "#source-geography" },
    innerHeight: 900,
    scrollY: 0,
    addEventListener(type, listener) { listeners.set(`window:${type}`, listener); },
    requestAnimationFrame(callback) { callback(); }
  };
  window.window = window;
  vm.runInNewContext(source, { window, document, console }, { filename: "js/reading-progress.js" });

  assert.equal(sourceDetails.open, true);
  assert.equal(sourceTarget.options.block, "start");
  assert.equal(links[0].classList.current, true);
  assert.equal(links[1].classList.current, false);
  assert.equal(stages[0].classList.active, true);
  assert.equal(stages[1].classList.active, false);
  assert.equal(stages[2].classList.active, false);
  assert.equal(timelineItems[0].classList.active, true);
});

test("拾忆第三段、来源块和正文脚注使用明确结构", () => {
  assert.match(html, /<section class="life life-aligned" id="street-life">/);
  assert.match(html, /class="life-copy"/);
  assert.match(html, /<details class="sources-details" id="sources-details">/);
  assert.doesNotMatch(html, /<details class="sources-details" id="sources-details" open>/);
  assert.equal((html.match(/<sup><a href="#source-/g) || []).length, 5);
  for (const id of ["source-geography", "source-bridge", "source-hubei", "source-breakfast", "source-ferry"]) {
    assert.match(html, new RegExp(`href="#${id}"`));
  }
});

test("两江示意图内联并提供真实绘制顺序、图例和键盘入口", () => {
  assert.doesNotMatch(html, /<img[^>]+rivers-(?:map|legible)\.svg/);
  assert.match(html, /<svg class="river-map-inline"/);
  assert.match(html, /data-river-path="yangtze"[^>]*pathLength="1"/);
  assert.match(html, /data-river-path="hanjiang"[^>]*pathLength="1"/);
  assert.match(html, /data-map-layer="districts"/);
  assert.match(html, /data-map-layer="confluence"/);
  assert.equal((html.match(/data-map-legend=/g) || []).length, 6);
  assert.equal((html.match(/class="map-legend"/g) || []).length, 1);
});

test("大桥时间线节点可操作并复用一组节点直接驱动模型", () => {
  assert.equal((html.match(/data-timeline-node=/g) || []).length, 3);
  assert.doesNotMatch(html, /data-timeline-scale/);
  const source = fs.readFileSync(path.join(projectRoot, "js/reading-progress.js"), "utf8");
  assert.match(source, /data-timeline-node/);
  assert.match(source, /jiangcheng:bridge-stage/);
  assert.match(source, /keydown/);
});

test("拾忆市井插画挂载蒸汽画布", () => {
  assert.match(html, /<canvas class="steam-canvas"[^>]*data-steam="street-life"[^>]*hidden/);
  assert.match(html, /js\/steam\.js/);
});

test("阅读脚本只在真实来源锚点时展开来源块", () => {
  const source = fs.readFileSync(path.join(projectRoot, "js/reading-progress.js"), "utf8");
  assert.match(source, /startsWith\("#source-"\)/);
  assert.match(source, /data-map-legend/);
  assert.match(source, /data-river-path/);
});

test("两江示意图等待进入视口时保持未绘制初始态", () => {
  const source = fs.readFileSync(path.join(projectRoot, "js/reading-progress.js"), "utf8");
  let enter = null;
  const makePath = name => ({
    dataset: { riverPath: name },
    style: {},
    animate() { return { finished: Promise.resolve() }; }
  });
  const makeLayer = name => ({
    dataset: { mapLayer: name },
    style: {},
    animate() { return { finished: Promise.resolve() }; }
  });
  const paths = [makePath("yangtze"), makePath("hanjiang")];
  const layers = [makeLayer("districts"), makeLayer("confluence")];
  const buttons = ["yangtze", "hanjiang", "confluence"].map(name => ({
    dataset: { mapLegend: name },
    addEventListener() {},
    getAttribute() { return "false"; }
  }));
  const figure = {
    dataset: {},
    classList: { add() {} },
    querySelectorAll(selector) {
      if (selector === "[data-river-path]") return paths;
      if (selector === "[data-map-layer]") return layers;
      if (selector === "[data-map-legend]") return buttons;
      return [];
    }
  };
  const document = {
    querySelector() { return null; },
    querySelectorAll(selector) { return selector === "[data-map-figure]" ? [figure] : []; },
    getElementById() { return null; },
    documentElement: { scrollHeight: 1000, clientHeight: 800 },
    addEventListener() {}
  };
  const window = {
    document,
    location: { hash: "" },
    innerHeight: 900,
    scrollY: 0,
    IntersectionObserver: function IntersectionObserver() {},
    JiangchengMotion: {
      reduced: () => false,
      observeOnce(element, callback) { enter = callback; }
    },
    addEventListener() {},
    requestAnimationFrame(callback) { callback(); }
  };
  window.window = window;
  vm.runInNewContext(source, { window, document, console }, { filename: "js/reading-progress.js" });

  assert.equal(figure.dataset.drawState, "pending");
  assert.deepEqual(paths.map(path => path.style.strokeDashoffset), ["1", "1"]);
  assert.deepEqual(layers.map(layer => layer.style.opacity), ["0", "0"]);
  assert.equal(typeof enter, "function");
});

test("城市展馆使用响应式图组、折叠桁架和共享播放器", () => {
  assert.ok((html.match(/type="image\/webp" srcset="assets\/images\/culture\//g) || []).length >= 3);
  for (const photo of ["culture/bridge-rail", "notes/street", "notes/bund-day"]) {
    assert.ok(html.includes(`type="image/avif" srcset="assets/images/${photo}.avif"`));
    assert.ok(html.includes(`src="assets/images/${photo}.webp"`));
  }
  assert.match(html, /<details class="culture-truss-details"/);
  assert.equal((html.match(/<video\b/g) || []).length, 1);
  assert.match(html, /data-film-src="assets\/media\/wuhan-city-night.mp4"/);
  assert.match(html, /data-film-src="assets\/media\/wuhan-timelapse-480p.mp4"/);
});
