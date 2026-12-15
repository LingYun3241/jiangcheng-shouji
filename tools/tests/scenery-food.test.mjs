import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = relativePath => fs.readFileSync(path.join(projectRoot, relativePath), "utf8");

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function articles(html, className) {
  const pattern = new RegExp(
    `<article\\b([^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*)>([\\s\\S]*?)<\\/article>`,
    "g"
  );
  return [...html.matchAll(pattern)].map(match => ({ attributes: match[1], body: match[2] }));
}

function attribute(attributes, name) {
  return attributes.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? "";
}

function scriptSources(html) {
  return [...html.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map(match => match[1]);
}

function loadClassicScript(relativePath, overrides = {}) {
  const window = {
    location: { pathname: "/scenery.html", search: "" },
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    CustomEvent: class CustomEvent {
      constructor(type, options = {}) {
        this.type = type;
        this.detail = options.detail;
      }
    },
    ...overrides
  };
  window.window = window;
  const document = {
    hidden: false,
    documentElement: { dataset: {} },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getElementById() { return null; },
    addEventListener() {},
    ...overrides.document
  };
  window.document = document;
  vm.runInNewContext(read(relativePath), { window, document, console }, { filename: relativePath });
  return window;
}

test("寻景保留五张卡、核心选择器和稳定锚点", () => {
  const html = read("scenery.html");
  const cards = articles(html, "place");
  assert.equal(cards.length, 5);
  assert.deepEqual(cards.map(card => attribute(card.attributes, "id")), [
    "place-tower",
    "place-east-lake",
    "place-yangtze-bridge",
    "place-hankou-bund",
    "place-jianghan-road"
  ]);
  for (const card of cards) {
    assert.ok(attribute(card.attributes, "data-category"));
    assert.ok(attribute(card.attributes, "data-keywords"));
    assert.ok(attribute(card.attributes, "data-aliases"));
    assert.match(card.body, /<h2\b/);
    assert.match(card.body, /class="metadata"/);
    assert.match(card.body, /<details>/);
    assert.match(card.body, /class="place-tags"/);
    assert.match(card.body, /class="place-aliases"/);
  }
  for (const selector of [
    'id="scenery-filters"',
    'id="search"',
    'id="category"',
    'id="result-count"',
    'id="places"',
    'id="no-results"'
  ]) {
    assert.ok(html.includes(selector), selector);
  }
});

test("寻景精简可见标签并保留完整搜索词和英文别名", () => {
  const cards = articles(read("scenery.html"), "place");
  assert.deepEqual(cards.map(card => attribute(card.attributes, "data-keywords")), [
    "登高 地标 古楼 园林", "步道 骑行 环湖 湖中道 东湖", "地标 长江 龟山 铁路 建筑",
    "自然 江岸 滨江 散步 轮渡 芦苇", "步行 商业街 老街 老建筑 街区 江汉关"
  ]);
  assert.deepEqual(cards.map(card => attribute(card.attributes, "data-aliases")), [
    "Yellow Crane Tower|tower", "East Lake|greenway", "Wuhan Yangtze River Bridge|bridge", "Hankou River Beach|bund", "Jianghan Road|street"
  ]);
  for (const { body } of cards) {
    const tags = body.match(/<ul class="place-tags"[^>]*>(.*?)<\/ul>/)[1];
    assert.equal((tags.match(/<li>/g) ?? []).length, 3);
  }
  assert.ok(stripTags(cards[0].body).includes("展陈"));
  assert.ok(stripTags(cards[1].body).includes("日落"));
  assert.ok(stripTags(cards[2].body).includes("钢桁架"));
  assert.ok(stripTags(cards[3].body).includes("亲水"));
  assert.ok(stripTags(cards[4].body).includes("建筑细部"));
  assert.ok(stripTags(cards[1].body).toLowerCase().includes("east lake"));
});

test("寻景地图提供五个按钮、五个无脚本链接和诚实的示意说明", () => {
  const html = read("scenery.html");
  const buttons = [...html.matchAll(/<button\b[^>]*data-map-target="([^"]+)"[^>]*>/g)].map(match => match[1]);
  const links = [...html.matchAll(/<a\b[^>]*data-map-link="([^"]+)"[^>]*>/g)].map(match => match[1]);
  const expected = [
    "place-tower",
    "place-east-lake",
    "place-yangtze-bridge",
    "place-hankou-bund",
    "place-jianghan-road"
  ];
  assert.deepEqual(buttons, expected);
  assert.deepEqual(links, expected);
  assert.match(html, /示意，非比例／非导航地图/);
  assert.match(html, /未使用精确坐标/);
  assert.match(html, /data-map-draw/);
  assert.equal((html.match(/pathLength="1"/g) ?? []).length, 2);
  assert.equal((html.match(/data-map-point="/g) ?? []).length, 5);
  assert.match(html, /data-map-buttons[^>]*hidden/);
});

test("寻景脚本顺序固定且不引入外部资源", () => {
  const html = read("scenery.html");
  assert.deepEqual(scriptSources(html), [
    "js/boot.js",
    "js/motion.js",
    "js/paper-texture.js",
    "js/time-of-day.js",
    "js/status.js",
    "js/scenery-map.js",
    "js/scenery.js",
    "js/view-transition.js"
  ]);
  assert.doesNotMatch(html, /(?:src|href)="https?:\/\//);
});

test("寻景和过早都提供五态时段开关", () => {
  for (const page of ["scenery.html", "food.html"]) {
    const html = read(page);
    assert.equal((html.match(/data-tod-switch/g) ?? []).length, 2, page);
    assert.match(html, /class="tod-switch tod-switch-footer" data-tod-switch/, page);
    assert.match(html, /js\/time-of-day\.js/, page);
  }
});

test("寻景五卡对应本地新图，桥桁架收在游览笔记内", () => {
  const cards = articles(read("scenery.html"), "place");
  const names = ["yellow-crane-tower", "east-lake-greenway", "wuhan-yangtze-river-bridge", "hankou-river-beach", "jianghan-road"];
  cards.forEach(({ body }, index) => {
    assert.ok(body.includes(`assets/images/scenery/${names[index]}.webp`));
    assert.ok(body.includes(`assets/images/scenery/${names[index]}.jpg`));
    assert.doesNotMatch(body, /用户供图/);
    assert.match(body, /<h2[^>]*>[^<]+<\/h2>\s*<p class="place-aliases" lang="en">[^<]+<\/p>/);
  });
  assert.match(cards[2].body, /<details>[\s\S]*<figure class="place-bridge">[\s\S]*程序化示意，非工程图[\s\S]*<\/details>/);
});

test("图鉴不盖角标，素材来源集中收录在拾忆", () => {
  const noodles = articles(read("food.html"), "recipe")[0];
  assert.match(noodles.body, /wuhan-hot-dry-noodles-960w\.webp/);
  assert.doesNotMatch(read("food.html") + read("scenery.html"), /AI 创作示意/);
  const [article, sources] = read("culture.html").split('<section class="sources"');
  assert.doesNotMatch(article, /AI 创作示意|AI 生成影像/);
  assert.match(sources, /过早图鉴的热干面/);
  assert.match(sources, /寻景图鉴和导游页.*AI 创作示意/);
  assert.match(noodles.body, /alt="一碗热干面，芝麻酱裹着面条，碗中点缀葱花和萝卜丁"/);
});

test("寻景搜索核心保持 AND 语义并索引整张可见卡片", () => {
  const scenery = loadClassicScript("js/scenery.js").JiangchengScenery;
  assert.equal(scenery.normalize("  EAST   Lake "), "east lake");
  assert.deepEqual(Array.from(scenery.tokenize("长江  骑行")), ["长江", "骑行"]);
  const place = {
    category: "自然风光",
    text: "东湖绿道 骑行 在湖中道看两侧水面，天气好时可以停下来等日落。 east lake"
  };
  assert.equal(scenery.matchesPlace(place, ["骑行", "日落"], "自然风光"), true);
  assert.equal(scenery.matchesPlace(place, ["长江", "骑行"], "自然风光"), false);
  assert.equal(scenery.matchesPlace(place, ["骑行"], "古迹建筑"), false);

  const element = {
    dataset: { category: "自然风光", keywords: "骑行", aliases: "East Lake" },
    textContent: "东湖绿道 游览笔记 在湖中道看两侧水面 East Lake"
  };
  const indexed = scenery.indexPlace(element);
  assert.equal(indexed.category, "自然风光");
  assert.ok(indexed.text.includes("湖中道"));
  assert.ok(indexed.text.includes("east lake"));
});

test("地图控制器增强链接、联动筛选并聚焦目标标题", () => {
  const map = loadClassicScript("js/scenery-map.js").JiangchengSceneryMap;
  const events = {};
  const createControl = id => ({
    id,
    dataset: { mapTarget: id, mapPoint: id, mapLink: id },
    hidden: false,
    disabled: false,
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    handlers: {},
    addEventListener(type, listener) { this.handlers[type] = listener; }
  });
  const buttons = ["place-tower", "place-east-lake"].map(createControl);
  const links = ["place-tower", "place-east-lake"].map(createControl);
  const points = ["place-tower", "place-east-lake"].map(createControl);
  const heading = { focus() { events.focused = true; } };
  const cards = new Map([
    ["place-tower", { scrollIntoView(options) { events.scroll = options; }, querySelector() { return heading; } }],
    ["place-east-lake", { scrollIntoView() {}, querySelector() { return heading; } }]
  ]);
  const section = { dataset: {}, hidden: false };
  const controller = map.createController({ section, buttons, links, points, cards, reduced: () => false });
  assert.deepEqual(links.map(link => link.hidden), [true, true]);
  assert.deepEqual(buttons.map(button => button.hidden), [false, false]);

  controller.setState(["place-tower"]);
  assert.equal(buttons[0].dataset.state, "match");
  assert.equal(buttons[1].dataset.state, "out");
  assert.equal(buttons[1].disabled, true);
  assert.equal(points[1].dataset.state, "out");

  points[1].handlers.click();
  assert.equal(events.focused, undefined, "筛掉的地图编号不能打开景点");
  buttons[0].handlers.focus();
  assert.equal(points[0].dataset.active, "true");
  buttons[0].handlers.blur();
  assert.equal(points[0].dataset.active, "false");
  points[0].handlers.click();
  assert.equal(heading.open, true, "地图编号展开游览笔记");
  assert.equal(events.focused, true);
  events.focused = false;
  buttons[0].handlers.click();
  assert.equal(events.scroll.behavior, "smooth");
  assert.equal(events.focused, true);
});

test("过早使用三个真实 h2、稳定锚点和固定脚本顺序", () => {
  const html = read("food.html");
  const cards = articles(html, "recipe");
  assert.equal(cards.length, 3);
  assert.deepEqual(cards.map(card => attribute(card.attributes, "id")), [
    "recipe-noodles",
    "recipe-doupi",
    "recipe-shaomai"
  ]);
  assert.equal((html.match(/<h2 class="recipe-title"/g) ?? []).length, 3);
  assert.doesNotMatch(html, /role="heading"/);
  assert.deepEqual(scriptSources(html), [
    "js/boot.js",
    "js/motion.js",
    "js/paper-texture.js",
    "js/time-of-day.js",
    "js/status.js",
    "js/steam.js",
    "js/view-transition.js"
  ]);
  assert.doesNotMatch(html, /(?:src|href)="https?:\/\//);
});

test("过早每张卡包含蒸汽画布、工序按钮和无数值口感纹理", () => {
  for (const card of articles(read("food.html"), "recipe")) {
    assert.match(card.body, /<canvas class="steam-canvas"[^>]*aria-hidden="true"[^>]*hidden/);
    assert.match(card.body, /class="recipe-content"/);
    assert.match(card.body, /class="recipe-steps"/);
    assert.match(card.body, /class="texture-strip"[^>]*aria-hidden="true"/);
    const texture = card.body.match(/<svg class="texture-strip"[^>]*aria-hidden="true">([\s\S]*?)<\/svg>/);
    assert.ok(texture);
    assert.equal(stripTags(texture[1]), "");
    assert.doesNotMatch(texture[1], /<meter|value=|%|评分/);
  }
});

test("工序讲解在没有动效脚本时依旧可用，每道食记提供四步提示", () => {
  for (const card of articles(read("food.html"), "recipe")) {
    assert.match(card.body, /<details name="breakfast">/, "三道食记共用一组原生折叠面板");
    const tips = [...card.body.matchAll(/data-tip="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(tips).size, 4, "工序说明不能重复或缺失");
    const buttons = tips.map(tip => ({
      dataset: { tip },
      addEventListener(type, listener) { this[type] = listener; },
      setAttribute(name, value) { this[name] = value; }
    }));
    const steps = { hidden: true, querySelectorAll: () => buttons };
    const tip = { hidden: true };
    const details = { open: false };
    const recipe = {
      id: attribute(card.attributes, "id"),
      querySelector: key => ({ ".recipe-steps": steps, ".recipe-tip": tip, details })[key]
    };
    loadClassicScript("js/steam.js", {
      location: { hash: "#" + recipe.id },
      document: { querySelectorAll: selector => selector === ".recipe" ? [recipe] : [] }
    });
    assert.equal(details.open, true);
    assert.equal(steps.hidden || tip.hidden, false);
    assert.equal(tip.textContent, tips[0]);
    for (const [index, button] of buttons.entries()) {
      button.click();
      assert.equal(tip.textContent, tips[index]);
      assert.equal(button["aria-pressed"], "true");
      assert.equal(buttons.filter(b => b["aria-pressed"] === "true").length, 1);
    }
  }
});

test("过早的独立互动区承载唯一热干面模型及二维替代", () => {
  const html = read("food.html");
  for (const card of articles(html, "recipe")) {
    assert.doesNotMatch(card.body, /data-model-slot=/);
    assert.match(card.body, /assets\/images\/food\/wuhan-/);
  }
  const experience = html.match(/<section class="bowl-experience"[\s\S]+?<\/section>/)?.[0] ?? "";
  assert.equal((html.match(/data-model-slot="bowl"/g) ?? []).length, 1);
  assert.match(experience, /data-model-slot="bowl"[^>]*hidden/);
  assert.match(experience, /class="bowl-fallback"/);
  assert.match(experience, /data-mix-status[^>]*role="status"/);
});

test("工序文字全部来自同一张卡的现有吃法或过早日常", () => {
  for (const card of articles(read("food.html"), "recipe")) {
    const sources = {
      eat: stripTags(card.body.match(/<dt>吃法<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1] ?? ""),
      daily: stripTags(card.body.match(/<dt>过早日常<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1] ?? "")
    };
    const steps = [...card.body.matchAll(/<button\b[^>]*data-step-source="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
    assert.ok(steps.length >= 3);
    for (const step of steps) {
      const source = sources[step[1]];
      assert.ok(source, `未知工序来源 ${step[1]}`);
      assert.ok(source.includes(stripTags(step[2])), `${stripTags(step[2])} 应来自现有文案`);
    }
  }
});

test("蒸汽粒子数量、生命周期和绘制边界可控", () => {
  const steam = loadClassicScript("js/steam.js").JiangchengSteam;
  let seed = 0;
  const random = () => {
    seed = (seed + 1) % 10;
    return seed / 10;
  };
  const particles = steam.createParticles(48, 320, 180, random);
  assert.equal(particles.length, 48);
  for (const particle of particles) {
    assert.ok(particle.x >= 0 && particle.x <= 320);
    assert.ok(particle.y >= 0 && particle.y <= 180);
    assert.ok(particle.life > 0);
  }
  steam.stepParticles(particles, 4000, 320, 180, random);
  for (const particle of particles) {
    assert.ok(particle.age < particle.life);
    assert.ok(particle.x >= 0 && particle.x <= 320);
    assert.ok(particle.y >= 0 && particle.y <= 180);
  }
  const calls = [];
  const context = {
    globalAlpha: 1,
    fillStyle: "",
    clearRect(...args) { calls.push(["clear", ...args]); },
    beginPath() { calls.push(["begin"]); },
    arc(...args) { calls.push(["arc", ...args]); },
    fill() { calls.push(["fill"]); }
  };
  steam.drawParticles(context, particles);
  assert.deepEqual(calls[0], ["clear", 0, 0, 320, 180]);
  assert.equal(calls.filter(call => call[0] === "fill").length, 48);
});

test("原有筛选回归保持结果与计数", () => {
  const html = read("scenery.html");
  const cards = articles(html, "place").map(card => ({
    id: attribute(card.attributes, "id"),
    category: attribute(card.attributes, "data-category"),
    text: stripTags(card.body).toLowerCase()
  }));
  const run = (query, selectedCategory = "") => cards
    .filter(card => (!selectedCategory || card.category === selectedCategory)
      && query.toLowerCase().trim().split(/\s+/).filter(Boolean).every(word => card.text.includes(word)))
    .map(card => card.id);
  assert.deepEqual(run(""), ["place-tower", "place-east-lake", "place-yangtze-bridge", "place-hankou-bund", "place-jianghan-road"]);
  assert.deepEqual(run("骑行"), ["place-east-lake"]);
  assert.deepEqual(run("", "自然风光"), ["place-east-lake", "place-hankou-bund"]);
  assert.deepEqual(run("骑行", "自然风光"), ["place-east-lake"]);
  assert.deepEqual(run("骑行", "古迹建筑"), []);
  assert.deepEqual(run("长江 骑行"), []);
  assert.deepEqual(run("  东湖  "), ["place-east-lake"]);
  assert.deepEqual(run("钢桁架"), ["place-yangtze-bridge"]);
  assert.deepEqual(run("亲水"), ["place-hankou-bund"]);
  assert.deepEqual(run("展陈"), ["place-tower"]);
  assert.deepEqual(run("建筑细部"), ["place-jianghan-road"]);
  assert.deepEqual(run("日落"), ["place-east-lake"]);
  assert.deepEqual(run("EAST LAKE"), ["place-east-lake"]);
});

test("派生插画保留原件并收敛背景色", () => {
  const original = read("assets/images/shaomai.svg");
  const adjusted = read("assets/illustrations/shaomai-adjusted.svg");
  assert.match(original, /#a95441/i);
  assert.doesNotMatch(adjusted, /#a95441/i);
  assert.match(adjusted, /width="800" height="450"/);
  assert.match(adjusted, /#efe8d6/i);
});

test("地图 SVG 是可独立显示的大字号示意资源", () => {
  const map = read("assets/illustrations/rivers-map.svg");
  assert.match(map, /width="800" height="500"/);
  assert.match(map, /viewBox="0 0 800 500"/);
  assert.equal((map.match(/data-map-point="/g) ?? []).length, 5);
  assert.doesNotMatch(map, /地理示意 · 非比例地图/);
});

test("寻景使用一主四次结构并提供筛选、空状态和分类事实钩子", () => {
  const html = read("scenery.html");
  const cards = articles(html, "place");
  assert.match(cards[0].attributes, /class="place place-featured"/);
  assert.equal(cards.slice(1).filter(card => /\bplace-secondary\b/.test(card.attributes)).length, 4);
  assert.match(html, /id="places"[^>]*data-layout="featured-grid"/);
  assert.match(html, /class="search-field-icon"[^>]*aria-hidden="true"/);
  assert.match(html, /class="notice-illustration"[^>]*aria-hidden="true"/);
  assert.match(html, /data-category-segments[^>]*role="radiogroup"/);
  assert.equal((html.match(/role="radio"/g) ?? []).length, 4);
  assert.match(html, /data-fact-chart/);
  for (const card of cards) {
    assert.match(card.body, /class="[^"]*\bplace-media\b[^"]*"/);
    assert.match(card.body, /class="details-content"/);
  }
});

test("寻景筛选先淡出未命中项并过渡计数，再提交最终隐藏状态", async () => {
  const animations = [];
  const listeners = new Map();
  const makePlace = (id, text) => ({
    id,
    hidden: false,
    textContent: text,
    dataset: { category: "自然风光", keywords: "", aliases: "" },
    style: {},
    classList: {
      values: new Set(),
      add(name) { this.values.add(name); },
      remove(name) { this.values.delete(name); },
      toggle(name, force) { force ? this.values.add(name) : this.values.delete(name); }
    },
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; },
    animate(keyframes, options) {
      animations.push({ target: id, keyframes, options });
      return { finished: Promise.resolve(), cancel() {} };
    },
    addEventListener() {}
  });
  const places = [makePlace("place-a", "东湖"), makePlace("place-b", "江滩")];
  const makeControl = () => ({
    value: "",
    hidden: false,
    dataset: {},
    textContent: "",
    setAttribute(name, value) { this[name] = value; },
    addEventListener(type, listener) { listeners.set(type, listener); },
    closest() { return null; },
    focus() {}
  });
  const filters = makeControl();
  const search = makeControl();
  const category = makeControl();
  const count = makeControl();
  const empty = makeControl();
  count.animate = (keyframes, options) => {
    animations.push({ target: "count", keyframes, options });
    return { finished: Promise.resolve(), cancel() {} };
  };
  const segments = ["", "自然风光"].map(value => ({
    dataset: { categoryOption: value },
    setAttribute() {},
    addEventListener() {}
  }));
  const document = {
    querySelector(selector) {
      return {
        "#scenery-filters": filters,
        "#search": search,
        "#category": category,
        "#result-count": count,
        "#no-results": empty,
        "[data-category-segments]": { hidden: true },
        "[data-fact-chart]": null
      }[selector] ?? null;
    },
    querySelectorAll(selector) {
      if (selector === ".place") return places;
      if (selector === "[data-category-option]") return segments;
      return [];
    }
  };
  const motion = {
    reduced: () => false,
    raf: () => ({ pause() {}, resume() {}, dispose() {} })
  };
  const scenery = loadClassicScript("js/scenery.js", {
    document,
    JiangchengMotion: motion,
    JiangchengSceneryMap: { controller: { setState() {} } }
  }).JiangchengScenery;
  assert.ok(scenery);

  search.value = "东湖";
  listeners.get("input")();
  assert.equal(places[1].hidden, false, "离场动画完成前不能立即隐藏");
  assert.ok(places[1].classList.values.has("is-leaving"));
  assert.ok(animations.some(animation => animation.target === "place-b"));
  assert.ok(animations.some(animation => animation.target === "count"));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(places[1].hidden, true);
  assert.equal(count.textContent, "共 1 处景点");
});

test("寻景详情和过早食记都提供可测量的高度过渡钩子", () => {
  const scenery = read("js/scenery.js");
  const steam = read("js/steam.js");
  assert.match(scenery, /details-content/);
  assert.match(scenery, /dataset\.expanded/);
  assert.match(scenery, /duration:\s*220/);
  assert.match(steam, /height/);
  assert.match(steam, /duration:\s*220/);
});

test("寻景未命中项离场后再对保留卡片执行 FLIP 重排", async () => {
  const listeners = new Map();
  const transforms = [];
  let places = [];
  const makePlace = (id, text, top) => ({
    id,
    hidden: false,
    textContent: text,
    dataset: { category: "自然风光", keywords: "", aliases: "" },
    style: {},
    classList: { add() {}, remove() {}, toggle() {} },
    getBoundingClientRect() {
      const shifted = id === "place-c" && places[1].hidden;
      return { left: 0, top: shifted ? top - 100 : top, width: 100, height: 100 };
    },
    animate() { return { finished: Promise.resolve(), cancel() {} }; },
    addEventListener() {}
  });
  places = [makePlace("place-a", "东湖", 0), makePlace("place-b", "江滩", 100), makePlace("place-c", "东湖", 200)];
  const makeControl = () => ({
    value: "",
    hidden: false,
    dataset: {},
    textContent: "",
    setAttribute() {},
    addEventListener(type, listener) { listeners.set(type, listener); },
    closest() { return null; },
    focus() {}
  });
  const count = makeControl();
  count.animate = () => ({ finished: Promise.resolve(), cancel() {} });
  const controls = {
    "#scenery-filters": makeControl(),
    "#search": makeControl(),
    "#category": makeControl(),
    "#result-count": count,
    "#no-results": makeControl(),
    "[data-category-segments]": { hidden: true },
    "[data-fact-chart]": null
  };
  const document = {
    querySelector(selector) {
      return controls[selector] ?? null;
    },
    querySelectorAll(selector) {
      if (selector === ".place") return places;
      return [];
    }
  };
  const motion = {
    reduced: () => false,
    raf(owner, callback) {
      const handle = { pause() {}, resume() {}, dispose() {} };
      queueMicrotask(() => callback(220));
      return handle;
    }
  };
  const search = controls["#search"];
  loadClassicScript("js/scenery.js", {
    document,
    JiangchengMotion: motion,
    JiangchengSceneryMap: { controller: { setState() {} } }
  });
  for (const place of places) {
    const original = place.getBoundingClientRect.bind(place);
    place.getBoundingClientRect = () => {
      const rect = original();
      transforms.push({ id: place.id, top: rect.top });
      return rect;
    };
  }

  search.value = "东湖";
  listeners.get("input")();
  await Promise.resolve();
  await Promise.resolve();
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(places[1].hidden, true);
  assert.ok(transforms.some(entry => entry.id === "place-c" && entry.top === 100), "离场后应测得保留卡片的新位置");
});

test("过早三卡使用同一栅格契约和稳定移动顺序", () => {
  const cards = articles(read("food.html"), "recipe");
  assert.deepEqual(cards.map(card => attribute(card.attributes, "data-recipe-order")), ["1", "2", "3"]);
  assert.ok(cards.every(card => !/recipe-featured/.test(card.attributes)));
  for (const card of cards) {
    assert.match(card.body, /class="recipe-photo"/);
    assert.match(card.body, /class="recipe-entry"/);
    assert.match(card.body, /class="recipe-content"/);
  }
});

test("蒸汽脚本提供可复用的晨雾挂载接口", () => {
  const steam = loadClassicScript("js/steam.js").JiangchengSteam;
  assert.equal(typeof steam.mount, "function");
  assert.equal(typeof steam.createMist, "function");
});

test("蒸汽进入视口前不创建动画任务", () => {
  const steam = loadClassicScript("js/steam.js", {
    IntersectionObserver: function IntersectionObserver() {},
    devicePixelRatio: 1
  }).JiangchengSteam;
  let visibilityCallback = null;
  let rafCalls = 0;
  const context = {
    setTransform() {},
    clearRect() {},
    beginPath() {},
    arc() {},
    fill() {}
  };
  const canvas = {
    width: 0,
    height: 0,
    hidden: true,
    style: {},
    getContext() { return context; },
    getBoundingClientRect() { return { width: 320, height: 180 }; }
  };
  const host = { id: "mist", querySelector() { return null; } };
  const motion = {
    reduced: () => false,
    raf() { rafCalls += 1; return { pause() {}, resume() {}, dispose() {} }; },
    observeVisibility(element, callback) { visibilityCallback = callback; },
    onReduced() {}
  };

  const instance = steam.createMist(canvas, host, motion);
  assert.ok(instance);
  assert.equal(rafCalls, 0);
  visibilityCallback(true);
  assert.equal(rafCalls, 1);
});

test("寻景分类可视化从卡片 DOM 生成计数和景点详情", () => {
  const container = {
    hidden: true,
    replaceChildren(node) { this.node = node; },
    append() {}
  };
  const makePlace = (category, title) => ({
    element: null,
    category,
    textContent: title,
    dataset: { category, keywords: "", aliases: "" },
    querySelector(selector) { return selector === "h2" ? { textContent: title } : null; }
  });
  const places = [makePlace("古迹建筑", "黄鹤楼"), makePlace("自然风光", "东湖绿道"), makePlace("古迹建筑", "武汉长江大桥")];
  for (const place of places) place.element = place;
  const scenery = loadClassicScript("js/scenery.js", {
    document: {
      createElement() {
        return {
          dataset: {},
          style: { setProperty() {} },
          children: [],
          attributes: {},
          setAttribute(name, value) { this.attributes[name] = value; },
          append(...nodes) { this.children.push(...nodes); },
          addEventListener() {}
        };
      }
    }
  }).JiangchengScenery;
  assert.equal(typeof scenery.initializeFactChart, "function");
  scenery.initializeFactChart(container, places, () => {});

  assert.equal(container.hidden, false);
  assert.equal(container.node.children.length, 2);
  assert.deepEqual(container.node.children.map(item => item.dataset.factCount), ["2", "1"]);
  assert.deepEqual(container.node.children.map(item => item.children.map(child => child.textContent)), [
    ["古迹建筑 · 2", "黄鹤楼、武汉长江大桥"],
    ["自然风光 · 1", "东湖绿道"]
  ]);
});
