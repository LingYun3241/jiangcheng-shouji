import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = file => fs.readFileSync(path.join(projectRoot, file), "utf8");

class FakeElement {
  constructor(tagName, options = {}) {
    this.tagName = tagName.toUpperCase();
    this.id = options.id || "";
    this.className = options.className || "";
    this.hidden = Boolean(options.hidden);
    this.dataset = { ...options.dataset };
    this.attributes = { ...options.attributes };
    this.children = [];
    this.listeners = new Map();
    this.textContent = options.textContent || "";
    this.value = options.value || "";
    this.href = options.href || "";
    this.type = options.type || "";
    this.focused = false;
    this.selected = false;
    this.removed = false;
    this.disabled = false;
    this.parent = null;
    this.style = { values: {}, setProperty(name, value) { this.values[name] = value; } };
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(type, listener, options) {
    const entries = this.listeners.get(type) || [];
    entries.push({ listener, once: Boolean(options?.once) });
    this.listeners.set(type, entries);
  }
  removeEventListener(type, listener) {
    this.listeners.set(type, (this.listeners.get(type) || []).filter(entry => entry.listener !== listener));
  }
  dispatch(type, event = {}) {
    for (const entry of [...(this.listeners.get(type) || [])]) {
      if (entry.once) this.removeEventListener(type, entry.listener);
      entry.listener({ type, target: this, currentTarget: this, preventDefault() {}, ...event });
    }
  }
  append(...children) {
    for (const child of children) {
      child.parent = this;
      this.textContent += child.textContent;
      this.children.push(child);
    }
  }
  replaceChildren(...children) {
    this.children = [];
    this.textContent = "";
    this.append(...children);
  }
  remove() {
    this.removed = true;
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter(child => child !== this);
    this.parent = null;
  }
  focus() { this.focused = true; }
  select() { this.selected = true; }
  reset() { this.value = ""; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  get parentElement() { return this.parent; }
  get previousElementSibling() {
    if (!this.parent) return null;
    const index = this.parent.children.indexOf(this);
    return index > 0 ? this.parent.children[index - 1] : null;
  }
  querySelector(selector) {
    if (!selector.startsWith(".")) return null;
    const className = selector.slice(1);
    const visit = element => {
      for (const child of element.children) {
        if (child.classList.contains(className)) return child;
        const found = visit(child);
        if (found) return found;
      }
      return null;
    };
    return visit(this);
  }
  closest(selector) {
    if (!selector.startsWith(".")) return null;
    const className = selector.slice(1);
    let element = this;
    while (element) {
      if (element.classList.contains(className)) return element;
      element = element.parent;
    }
    return null;
  }
  get classList() {
    const owner = this;
    const names = () => new Set(owner.className.split(/\s+/).filter(Boolean));
    return {
      add(...values) {
        const current = names();
        values.forEach(value => current.add(value));
        owner.className = [...current].join(" ");
      },
      remove(...values) {
        const current = names();
        values.forEach(value => current.delete(value));
        owner.className = [...current].join(" ");
      },
      toggle(value, force) {
        const current = names();
        const enabled = force === undefined ? !current.has(value) : Boolean(force);
        if (enabled) current.add(value); else current.delete(value);
        owner.className = [...current].join(" ");
        return enabled;
      },
      contains(value) { return names().has(value); }
    };
  }
}

function createRuntime(elements, options = {}) {
  const byId = new Map(elements.filter(element => element.id).map(element => [element.id, element]));
  const byClass = new Map();
  for (const element of elements) {
    for (const name of element.className.split(/\s+/).filter(Boolean)) {
      byClass.set(name, [...(byClass.get(name) || []), element]);
    }
  }
  const documentListeners = new Map();
  const windowListeners = new Map();
  const timers = new Map();
  const storage = new Map(options.storage || []);
  let nextTimer = 0;
  const document = {
    hidden: false,
    documentElement: new FakeElement("html"),
    createElement: tagName => new FakeElement(tagName),
    querySelector(selector) {
      if (selector.startsWith("#")) return byId.get(selector.slice(1)) || null;
      if (selector.startsWith(".")) return byClass.get(selector.slice(1))?.[0] || null;
      const dataName = selector.match(/^\[data-([a-z-]+)\]$/)?.[1];
      if (dataName) {
        const key = dataName.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
        return elements.find(element => Object.hasOwn(element.dataset, key)) || null;
      }
      return null;
    },
    querySelectorAll(selector) {
      return selector.startsWith(".") ? [...(byClass.get(selector.slice(1)) || [])] : [];
    },
    addEventListener(type, listener) { documentListeners.set(type, [...(documentListeners.get(type) || []), listener]); },
    removeEventListener(type, listener) { documentListeners.set(type, (documentListeners.get(type) || []).filter(entry => entry !== listener)); },
    dispatch(type, event = {}) {
      for (const listener of [...(documentListeners.get(type) || [])]) listener({ type, preventDefault() {}, ...event });
    },
    execCommand: options.execCommand || (() => false)
  };
  const window = {
    document,
    location: { pathname: options.pathname || "/guide.html" },
    navigator: { onLine: options.online ?? true, clipboard: options.clipboard },
    matchMedia: query => ({
      matches: Boolean(options.reducedMotion) && query.includes("prefers-reduced-motion"),
      addEventListener() {},
      removeEventListener() {}
    }),
    sessionStorage: {
      getItem: key => storage.get(`session:${key}`) ?? null,
      setItem: (key, value) => storage.set(`session:${key}`, value),
      removeItem: key => storage.delete(`session:${key}`)
    },
    addEventListener(type, listener) { windowListeners.set(type, [...(windowListeners.get(type) || []), listener]); },
    removeEventListener(type, listener) { windowListeners.set(type, (windowListeners.get(type) || []).filter(entry => entry !== listener)); },
    dispatch(type, event = {}) {
      for (const listener of [...(windowListeners.get(type) || [])]) listener({ type, preventDefault() {}, ...event });
    },
    CustomEvent: class CustomEvent {
      constructor(type, eventOptions = {}) { this.type = type; this.detail = eventOptions.detail; }
    }
  };
  window.window = window;
  const context = vm.createContext({
    window,
    document,
    navigator: window.navigator,
    sessionStorage: window.sessionStorage,
    URL,
    URLSearchParams,
    AbortController,
    fetch: options.fetch,
    console,
    setTimeout(callback, delay) {
      nextTimer += 1;
      timers.set(nextTimer, { callback, delay });
      return nextTimer;
    },
    clearTimeout(id) { timers.delete(id); }
  });
  for (const script of options.scripts || []) vm.runInContext(read(script), context, { filename: script });
  return {
    window,
    document,
    timers,
    storage,
    byId: id => elements.find(element => element.id === id),
    runTimer(delay) {
      const entry = [...timers.entries()].find(([, timer]) => timer.delay === delay);
      assert.ok(entry, `应存在 ${delay}ms 计时器`);
      timers.delete(entry[0]);
      entry[1].callback();
    }
  };
}
function guideFixture(options = {}) {
  const status = new FakeElement("div", {
    className: "status-bar guide-status",
    dataset: { guideStatus: "", state: "loading" }
  });
  const state = new FakeElement("h3", { id: "guide-state", textContent: "正在准备导游", attributes: { "data-status-title": "" } });
  const info = new FakeElement("p", { id: "guide-info", className: "metadata", attributes: { "data-status-detail": "" } });
  status.append(state, info);
  const promptRows = [1, 2, 3, 4, 5, 6].map(index => {
    const item = new FakeElement("li", { className: "question-item" });
    const question = new FakeElement("button", { className: "question-button", dataset: { question: `问题 ${index}` }, textContent: `摘要 ${index}` });
    const scenario = new FakeElement("small", { className: "question-scenario", textContent: `适用场景 ${index}` });
    const button = new FakeElement("button", {
      className: "copy-button",
      attributes: { "aria-label": `复制提问 ${index}` }
    });
    button.append(
      new FakeElement("span", { className: "copy-button-icon", textContent: "⧉" }),
      new FakeElement("span", { className: "copy-button-label", textContent: "复制问题" })
    );
    item.append(question, scenario, button);
    return { item, question, scenario, button };
  });
  const elements = [
    status,
    state,
    info,
    new FakeElement("span", { id: "guide-badge", hidden: true }),
    new FakeElement("a", { id: "guide-external", hidden: true }),
    new FakeElement("button", { id: "guide-retry" }),
    new FakeElement("details", { id: "guide-chat", attributes: { open: "" } }),
    new FakeElement("div", { id: "guide-embed", hidden: true }),
    new FakeElement("figure", { id: "guide-kiosk", dataset: { state: "idle" } }),
    new FakeElement("span", { id: "guide-kiosk-lamp" }),
    new FakeElement("p", { id: "copy-status" }),
    new FakeElement("span", { id: "copy-status-icon" }),
    new FakeElement("div", { id: "copy-feedback", className: "status-bar copy-feedback", dataset: { state: "idle" } }),
    new FakeElement("textarea", { id: "copy-manual", hidden: true }),
    new FakeElement("form", { id: "notebook-search", dataset: { notebookSearch: "" } }),
    new FakeElement("input", { id: "notebook-query" }),
    new FakeElement("p", { id: "notebook-status" }),
    new FakeElement("ul", { id: "notebook-results" }),
    ...promptRows.flatMap(({ item, question, scenario, button }) => [item, question, scenario, button])
  ];
  const runtime = createRuntime(elements, {
    online: false,
    scripts: ["config/guide-config.js", "js/status.js", "js/data.js", "js/notebook-search.js", "js/guide.js"],
    ...options
  });
  runtime.copyButtons = promptRows.map(({ button }) => button);
  runtime.questions = promptRows.map(({ question }) => question);
  return runtime;
}

test("导游离线时不创建 iframe，并保留恢复入口", () => {
  const runtime = guideFixture();
  assert.equal(runtime.byId("guide-state").textContent, "已离线");
  assert.equal(runtime.byId("guide-embed").children.length, 0);
  assert.equal(runtime.byId("guide-retry").hidden, false);
  assert.equal(runtime.byId("guide-external").hidden, false);
  assert.equal(runtime.byId("guide-kiosk").dataset.state, "offline");
  assert.equal(runtime.document.querySelector("[data-guide-status]").dataset.state, "offline");
});

test("首次 pageshow 保留离线原因，重试时展开聊天区", () => {
  const runtime = guideFixture();
  runtime.window.dispatch("pageshow", { persisted: false });
  assert.equal(runtime.byId("guide-kiosk").dataset.state, "offline");
  assert.equal(runtime.byId("guide-info").hidden, false);
  runtime.byId("guide-chat").open = false;
  runtime.window.navigator.onLine = true;
  runtime.byId("guide-retry").dispatch("click");
  assert.equal(runtime.byId("guide-chat").open, true);
  runtime.byId("guide-embed").children[0].dispatch("load");
  assert.equal(runtime.byId("guide-info").hidden, true);
});

test("iframe load 只进入未验证中性状态", () => {
  const runtime = guideFixture();
  runtime.window.navigator.onLine = true;
  runtime.byId("guide-retry").dispatch("click");
  assert.equal(runtime.byId("guide-state").textContent, "正在加载");
  const frame = runtime.byId("guide-embed").children[0];
  frame.dispatch("load");
  assert.equal(runtime.byId("guide-state").textContent, "服务未验证");
  assert.equal(runtime.timers.size, 0);
  assert.equal(runtime.byId("guide-kiosk").dataset.state, "embedded-unverified");
  assert.equal(runtime.document.querySelector("[data-guide-status]").dataset.state, "neutral");
});

test("导游在线首开也不连接第三方，加载后只请求 iframe", () => {
  let requests = 0;
  const runtime = guideFixture({ online: true, fetch: () => { requests += 1; } });
  assert.equal(runtime.byId("guide-embed").children.length, 0);
  assert.equal(runtime.byId("guide-state").textContent, "导游尚未加载");
  assert.equal(runtime.byId("guide-retry").textContent, "加载在线导游");
  assert.equal(runtime.timers.size, 0);
  runtime.byId("guide-retry").dispatch("click");
  const frames = runtime.byId("guide-embed").children;
  assert.equal(frames.length, 1);
  assert.equal(frames[0].referrerPolicy, "no-referrer");
  assert.equal(frames[0].allow, undefined);
  assert.equal(requests, 0);
});

test("收起在线面板会取消当前请求，旧回调不能改变离线检索状态", () => {
  const runtime = guideFixture({ online: true });
  runtime.byId("guide-retry").dispatch("click");
  const frame = runtime.byId("guide-embed").children[0];
  const chat = runtime.byId("guide-chat");
  chat.open = false;
  chat.dispatch("toggle");
  assert.equal(frame.removed, true);
  assert.equal(runtime.timers.size, 0);
  frame.dispatch("load");
  frame.dispatch("error");
  assert.equal(runtime.byId("guide-state").textContent, "导游尚未加载");
  assert.equal(runtime.byId("guide-embed").children.length, 0);
});

test("三张路线笺包含三段正文、可直接访问的本地锚点和独立 TXT 文件名", () => {
  const sheets = [...read("guide.html").matchAll(/<details class="walk-sheet"[^>]*>([\s\S]+?)<\/details>/g)];
  assert.equal(sheets.length, 3);
  const names = new Set();
  for (const [, sheet] of sheets) {
    assert.equal(sheet.match(/<li>/g).length, 3);
    names.add(sheet.match(/download="([^"]+\.txt)"/)[1]);
    const links = [...sheet.matchAll(/href="([a-z]+\.html)#([\w-]+)"/g)];
    assert.ok(links.length > 0);
    for (const [, file, id] of links) assert.ok(read(file).includes('id="' + id + '"'));
  }
  assert.equal(names.size, 3);
});

test("站内检索支持类别与多个词共同筛选", () => {
  const runtime = guideFixture();
  const input = runtime.byId("notebook-query");
  input.value = "景点  骑行";
  input.dispatch("input");
  const results = runtime.byId("notebook-results").children;
  assert.equal(results.length, 1);
  assert.equal(results[0].children[0].href, "scenery.html#place-east-lake");
});

test("单次 12 秒截止进入可重试失败态", () => {
  const runtime = guideFixture();
  runtime.window.navigator.onLine = true;
  runtime.byId("guide-retry").dispatch("click");
  const frame = runtime.byId("guide-embed").children[0];
  runtime.runTimer(12000);
  assert.equal(frame.removed, true);
  assert.equal(runtime.byId("guide-state").textContent, "导游嵌入超时");
  assert.equal(runtime.byId("guide-retry").hidden, false);
  assert.equal(runtime.byId("guide-kiosk").dataset.state, "failure");
});

test("重试使旧 iframe 和旧回调失效", () => {
  const runtime = guideFixture();
  runtime.window.navigator.onLine = true;
  runtime.byId("guide-retry").dispatch("click");
  const firstFrame = runtime.byId("guide-embed").children[0];
  runtime.byId("guide-retry").dispatch("click");
  const secondFrame = runtime.byId("guide-embed").children.at(-1);
  firstFrame.dispatch("load");
  assert.equal(runtime.byId("guide-state").textContent, "正在加载");
  secondFrame.dispatch("load");
  assert.equal(runtime.byId("guide-state").textContent, "服务未验证");
});

test("离页取消当前尝试，返回后不自动重载", () => {
  const runtime = guideFixture();
  runtime.window.navigator.onLine = true;
  runtime.byId("guide-retry").dispatch("click");
  const frame = runtime.byId("guide-embed").children[0];
  runtime.window.dispatch("pagehide", { persisted: true });
  assert.equal(frame.removed, true);
  assert.equal(runtime.timers.size, 0);
  runtime.window.dispatch("pageshow", { persisted: true });
  assert.equal(runtime.byId("guide-embed").children.length, 0);
  assert.equal(runtime.byId("guide-state").textContent, "导游尚未加载");
});

test("可观测 iframe error 显示失败态", () => {
  const runtime = guideFixture();
  runtime.window.navigator.onLine = true;
  runtime.byId("guide-retry").dispatch("click");
  runtime.byId("guide-embed").children[0].dispatch("error");
  assert.equal(runtime.byId("guide-state").textContent, "导游嵌入加载失败");
  assert.equal(runtime.byId("guide-embed").hidden, true);
  assert.equal(runtime.byId("guide-kiosk").dataset.state, "failure");
});

test("站内检索返回真实条目并明确不是 AI 回答", () => {
  const runtime = guideFixture();
  const input = runtime.byId("notebook-query");
  assert.equal(runtime.byId("notebook-status").dataset.state, "empty");
  assert.equal(runtime.byId("notebook-results").children.length, 0);
  assert.match(runtime.byId("notebook-status").textContent, /输入关键词/);
  input.value = "黄鹤楼";
  input.dispatch("input");
  const results = runtime.byId("notebook-results").children;
  assert.equal(results.length, 1);
  assert.match(results[0].textContent, /黄鹤楼/);
  assert.equal(results[0].children[0].href, "scenery.html#place-tower");
  assert.match(runtime.byId("notebook-status").textContent, /站内检索，不是 AI 回答/);
  assert.equal(runtime.byId("notebook-status").dataset.state, "ready");
  input.value = "不存在的词";
  input.dispatch("input");
  assert.equal(runtime.byId("notebook-results").children.length, 0);
  assert.match(runtime.byId("notebook-status").textContent, /没有找到/);
  assert.equal(runtime.byId("notebook-status").dataset.state, "empty");

  input.value = "greenway";
  input.dispatch("input");
  assert.equal(runtime.byId("notebook-results").children.length, 1);
  assert.equal(runtime.byId("notebook-results").children[0].children[0].href, "scenery.html#place-east-lake");
});

test("浏览器离线事件会取消当前尝试且联网后不自动重载", () => {
  const runtime = guideFixture();
  runtime.window.navigator.onLine = true;
  runtime.byId("guide-retry").dispatch("click");
  const frame = runtime.byId("guide-embed").children[0];
  runtime.window.dispatch("offline");
  assert.equal(frame.removed, true);
  assert.equal(runtime.timers.size, 0);
  assert.equal(runtime.byId("guide-state").textContent, "已离线");
  runtime.window.dispatch("online");
  assert.equal(runtime.byId("guide-embed").children.length, 0);
  assert.equal(runtime.byId("guide-state").textContent, "导游尚未加载");
});

test("复制提问保留成功反馈和手动复制回退", async () => {
  const copied = [];
  const runtime = guideFixture();
  runtime.window.navigator.clipboard = { writeText: async value => copied.push(value) };
  runtime.copyButtons[0].dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(copied, ["问题 1"]);
  assert.match(runtime.byId("copy-status").textContent, /已复制/);
  assert.equal(runtime.copyButtons[0].querySelector(".copy-button-label").textContent, "已复制");
  assert.equal(runtime.byId("copy-status-icon").textContent, "✓");
  assert.equal(runtime.byId("copy-feedback").dataset.state, "ready");
  assert.equal(runtime.copyButtons[0].classList.contains("is-copied"), true);
  assert.equal(runtime.questions[0].classList.contains("is-selected"), true);
  runtime.runTimer(1500);
  assert.equal(runtime.copyButtons[0].querySelector(".copy-button-label").textContent, "复制问题");
  assert.equal(runtime.copyButtons[0].classList.contains("is-copied"), false);
  assert.equal(runtime.questions[0].classList.contains("is-selected"), false);

  runtime.questions[2].dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(copied, ["问题 1", "问题 3"]);

  runtime.window.navigator.clipboard = { writeText: async () => { throw new Error("denied"); } };
  runtime.copyButtons[1].dispatch("click");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(runtime.byId("copy-manual").hidden, false);
  assert.equal(runtime.byId("copy-manual").value, "问题 2");
  assert.equal(runtime.byId("copy-manual").selected, true);
  assert.match(runtime.byId("copy-status").textContent, /手动复制/);
  assert.equal(runtime.byId("copy-status-icon").textContent, "!");
  assert.equal(runtime.byId("copy-feedback").dataset.state, "error");
});
function loginFixture(storage = [], options = {}) {
  const card = new FakeElement("div", { id: "passport-card", className: "passport pass-ticket pass-card" });
  const flipper = new FakeElement("div", { className: "pass-flipper" });
  const front = new FakeElement("div", { className: "pass-face pass-face-front" });
  const back = new FakeElement("div", { className: "pass-face pass-face-back" });
  flipper.append(front, back);
  card.append(flipper);
  const elements = [
    new FakeElement("h1", { id: "pass-heading" }),
    new FakeElement("span", { id: "pass-help" }),
    new FakeElement("form", { id: "login-form" }),
    new FakeElement("p", { id: "login-unavailable" }),
    new FakeElement("button", { id: "fill-demo" }),
    new FakeElement("input", { id: "account" }),
    new FakeElement("input", { id: "password", type: "password" }),
    new FakeElement("button", { id: "toggle-password" }),
    new FakeElement("p", { id: "login-feedback" }),
    new FakeElement("div", { id: "login-feedback-status", className: "status-bar login-feedback-status", dataset: { state: "idle" } }),
    new FakeElement("span", { id: "login-feedback-icon" }),
    new FakeElement("p", { id: "account-error" }),
    new FakeElement("p", { id: "password-error" }),
    new FakeElement("span", { id: "account-error-icon" }),
    new FakeElement("span", { id: "password-error-icon" }),
    new FakeElement("div", { id: "pass-issued", hidden: true }),
    new FakeElement("h2", { id: "login-success" }),
    new FakeElement("div", { id: "login-success-status", className: "status-bar login-success-status", dataset: { state: "ready" } }),
    new FakeElement("button", { id: "login-submit", className: "button primary login-submit" }),
    new FakeElement("button", { id: "logout" }),
    new FakeElement("p", { id: "current-state" }),
    card,
    flipper,
    front,
    back,
    new FakeElement("span", { id: "issued-stamp" })
  ];
  return createRuntime(elements, {
    pathname: "/login.html",
    storage,
    scripts: ["js/pass-flip.js", "js/login.js"],
    ...options
  });
}

test("表单无可提交的账号或密码，脚本未就绪时不能输入或提交", () => {
  const html = read("login.html");
  const form = html.match(/<form id="login-form"[\s\S]*?<\/form>/)[0];
  assert.match(form, /method="post"/);
  assert.match(form, /action="login.html"/);
  assert.doesNotMatch(form, /\bname=/);
  assert.equal((form.match(/<input [^>]*disabled/g) || []).length, 2);
  assert.match(form, /id="login-submit"[^>]*disabled/);
  assert.match(html, /id="login-unavailable"/);
});

test("动画脚本缺失时仍可填入演示凭据、签发、退出和同步历史缓存", () => {
  const runtime = loginFixture([], { scripts: ["js/login.js"] });
  const card = runtime.byId("passport-card");
  const issued = () => card.classList.contains("is-issued");
  runtime.byId("fill-demo").dispatch("click");
  assert.equal(runtime.byId("account").value, "wuhan-demo");
  assert.equal(runtime.byId("password").value, "jiangcheng2026");
  assert.equal(runtime.byId("login-submit").focused, true);
  assert.equal(issued(), false);
  runtime.byId("login-form").dispatch("submit");
  assert.equal(issued(), true);
  assert.equal(card.querySelector(".pass-face-back").inert, false);
  runtime.byId("logout").dispatch("click");
  assert.equal(issued(), false);
  assert.equal(card.querySelector(".pass-face-front").inert, false);
  runtime.storage.set("session:jiangcheng-demo-pass", "issued");
  runtime.window.dispatch("pageshow", { persisted: true });
  assert.equal(issued(), true);
  runtime.storage.clear();
  runtime.window.dispatch("pageshow", { persisted: true });
  assert.equal(issued(), false);
});

test("登录保留五种提交场景、焦点和字段级错误", () => {
  const runtime = loginFixture();
  const form = runtime.byId("login-form");
  const account = runtime.byId("account");
  const password = runtime.byId("password");
  const feedback = runtime.byId("login-feedback");

  form.dispatch("submit");
  assert.equal(feedback.textContent, "请输入账号和密码。");
  assert.equal(runtime.byId("login-feedback-status").dataset.state, "error");
  assert.equal(runtime.byId("login-feedback-icon").textContent, "!");
  assert.equal(account.getAttribute("aria-invalid"), "true");
  assert.equal(password.getAttribute("aria-invalid"), "true");
  assert.equal(account.focused, true);
  assert.equal(runtime.byId("account-error").textContent, "请输入账号。");
  assert.equal(runtime.byId("password-error").textContent, "请输入密码。");

  account.focused = false;
  account.value = "wuhan-demo";
  form.dispatch("submit");
  assert.equal(feedback.textContent, "请输入密码。");
  assert.equal(password.focused, true);
  assert.equal(runtime.byId("account-error").textContent, "");

  password.focused = false;
  account.value = "";
  password.value = "jiangcheng2026";
  form.dispatch("submit");
  assert.equal(feedback.textContent, "请输入账号。");
  assert.equal(account.focused, true);

  account.value = "wrong";
  password.value = "wrong";
  form.dispatch("submit");
  assert.equal(feedback.textContent, "账号或密码不正确，请核对公开演示凭据。");

  account.value = "wuhan-demo";
  password.value = "jiangcheng2026";
  form.dispatch("submit");
  assert.equal(runtime.byId("pass-issued").hidden, false);
  assert.equal(runtime.byId("pass-help").hidden, true);
  assert.equal(runtime.byId("pass-heading").textContent, "欢迎来武汉");
  assert.equal(runtime.byId("login-success").focused, true);
  assert.equal(runtime.byId("login-submit").disabled, true);
  assert.equal(runtime.byId("current-state").textContent, "当前登录状态：已登录（wuhan-demo）。");
  assert.equal(runtime.storage.get("session:jiangcheng-demo-pass"), "issued");
  assert.equal([...runtime.storage.values()].some(value => String(value).includes("jiangcheng2026")), false);
});

test("登录翻转期间禁用重复提交且不夺走成功焦点", () => {
  const runtime = loginFixture();
  const form = runtime.byId("login-form");
  runtime.byId("account").value = "wuhan-demo";
  runtime.byId("password").value = "jiangcheng2026";
  form.dispatch("submit");
  runtime.byId("account").value = "wrong";
  runtime.byId("password").value = "wrong";
  form.dispatch("submit");
  assert.equal(runtime.byId("login-feedback").textContent, "");
  assert.equal(runtime.byId("login-success").focused, true);
  assert.equal(runtime.byId("login-submit").disabled, true);
  runtime.runTimer(900);
  assert.equal(runtime.byId("login-submit").disabled, false);
});

test("登录刷新恢复、退出和密码显隐保持原行为", () => {
  const runtime = loginFixture([["session:jiangcheng-demo-pass", "issued"]]);
  assert.equal(runtime.byId("login-form").hidden, true);
  assert.equal(runtime.byId("pass-issued").hidden, false);
  assert.equal(runtime.byId("current-state").textContent, "当前登录状态：已登录（wuhan-demo）。");
  assert.equal(runtime.byId("current-state").classList.contains("visually-hidden"), true);

  const toggle = runtime.byId("toggle-password");
  toggle.dispatch("click");
  assert.equal(runtime.byId("password").type, "text");
  assert.equal(toggle.textContent, "隐藏密码");
  toggle.dispatch("click");
  assert.equal(runtime.byId("password").type, "password");

  runtime.byId("logout").dispatch("click");
  assert.equal(runtime.byId("login-form").hidden, false);
  assert.equal(runtime.byId("pass-issued").hidden, true);
  assert.equal(runtime.byId("current-state").textContent, "已退出。当前登录状态：未登录。");
  assert.equal(runtime.byId("current-state").classList.contains("visually-hidden"), false);
  assert.equal(runtime.storage.has("session:jiangcheng-demo-pass"), false);
});

test("签发和退出驱动 CSS 3D 等价翻转及落章", () => {
  const runtime = loginFixture();
  runtime.byId("account").value = "wuhan-demo";
  runtime.byId("password").value = "jiangcheng2026";
  runtime.byId("login-form").dispatch("submit");
  const card = runtime.byId("passport-card");
  assert.equal(card.classList.contains("is-issued"), true);
  assert.equal(card.classList.contains("is-flipping"), true);
  assert.equal(runtime.byId("issued-stamp").classList.contains("is-stamping"), true);
  runtime.runTimer(900);
  assert.equal(card.classList.contains("is-flipping"), false);
  assert.equal(runtime.byId("issued-stamp").classList.contains("is-stamping"), false);

  runtime.byId("logout").dispatch("click");
  assert.equal(card.classList.contains("is-issued"), false);
  assert.equal(card.classList.contains("is-flipping"), true);
});

test("签发面使用真实 Y 轴 3D 翻转并隐藏背面", () => {
  const runtime = loginFixture();
  const card = runtime.byId("passport-card");
  const flipper = card.querySelector(".pass-flipper");
  const front = card.querySelector(".pass-face-front");
  const back = card.querySelector(".pass-face-back");
  assert.equal(flipper.style.values["transform-style"], "preserve-3d");
  assert.equal(front.style.values["backface-visibility"], "hidden");
  assert.equal(back.style.values["backface-visibility"], "hidden");
  assert.equal(back.style.values.transform, "rotateY(180deg)");
  assert.equal(back.inert, true);

  runtime.window.JiangchengPass.showIssued();
  assert.equal(flipper.style.values.transform, "rotateY(180deg)");
  assert.equal(front.inert, true);
  assert.equal(back.inert, false);
  runtime.window.JiangchengPass.showForm();
  assert.equal(flipper.style.values.transform, "rotateY(0deg)");
  assert.equal(front.inert, false);
  assert.equal(back.inert, true);
});

test("减少动态时使用短时降级且不遗留翻转类", () => {
  const runtime = loginFixture([], { reducedMotion: true });
  const back = runtime.byId("passport-card").querySelector(".pass-face-back");
  runtime.window.JiangchengPass.showIssued();
  assert.equal(runtime.byId("passport-card").classList.contains("is-flipping"), true);
  assert.equal(back.style.values.opacity, "0");
  assert.equal(back.dataset.reducedFade, "active");
  runtime.runTimer(120);
  assert.equal(runtime.byId("passport-card").classList.contains("is-flipping"), false);
  assert.equal(back.style.values.opacity, "1");
  assert.equal(back.dataset.reducedFade, "settled");
});

test("指针悬停写入视差变量，减少动态时不写入", () => {
  const runtime = loginFixture();
  const card = runtime.byId("passport-card");
  card.dispatch("pointermove", { clientX: 75, clientY: 25, currentTarget: card });
  assert.equal(card.style.values["--pass-x"], "0.50");
  assert.equal(card.style.values["--pass-y"], "-0.50");
  card.dispatch("pointerleave", { currentTarget: card });
  assert.equal(card.style.values["--pass-x"], "0");
  assert.equal(card.style.values["--pass-y"], "0");

  const reduced = loginFixture([], { reducedMotion: true });
  const reducedCard = reduced.byId("passport-card");
  reducedCard.dispatch("pointermove", { clientX: 75, clientY: 25, currentTarget: reducedCard });
  assert.equal(reducedCard.style.values["--pass-x"], undefined);
});

test("导游和通行证 HTML 保留契约并提供无脚本静态路径", () => {
  const guide = read("guide.html");
  const login = read("login.html");
  for (const id of [
    "guide-state", "guide-info", "guide-badge", "guide-external", "guide-embed",
    "guide-retry", "notebook-search", "notebook-query", "notebook-results",
    "copy-status", "copy-manual"
  ]) assert.ok(guide.includes(`id="${id}"`), `guide.html 缺少 #${id}`);
  assert.match(guide, /站内检索，不是 AI 回答/);
  assert.match(guide, /assets\/illustrations\/dock-kiosk\.svg/);
  assert.match(guide, /id="guide-chat"/);
  assert.match(guide, /id="guide-kiosk-lamp"/);
  assert.match(guide, /class="question-button"/);
  assert.match(guide, /class="status-bar guide-status"/);
  assert.match(guide, /class="notebook-status status-bar"/);
  assert.ok(guide.indexOf('id="guide-kiosk"') < guide.indexOf('id="guide-chat"'));
  assert.equal(guide.match(/class="question-item"/g).length, 6);
  assert.equal(guide.match(/data-question="[^"]{20,}"/g).length, 6);
  assert.equal(guide.match(/class="copy-button"/g).length, 6);
  assert.match(guide, /data-guide-chat-region/);
  assert.match(guide, /class="guide-network network-note"/);
  assert.match(guide, /class="question-scenario"/);
  assert.match(guide, /class="copy-button-icon"/);
  assert.match(guide, /id="copy-status-icon"/);
  for (const script of ["motion", "time-of-day", "status", "data", "notebook-search", "guide"]) {
    assert.match(guide, new RegExp(`js/${script}\\.js`));
  }
  for (const id of [
    "login-form", "account", "password", "toggle-password", "login-feedback",
    "pass-issued", "login-success", "logout", "current-state"
  ]) assert.ok(login.includes(`id="${id}"`), `login.html 缺少 #${id}`);
  assert.match(login, /课堂演示，非真实身份认证/);
  assert.match(login, /课堂演示/);
  assert.match(login, /class="passport pass-ticket pass-card"/);
  assert.match(login, /class="pass-flipper"/);
  assert.match(login, /class="pass-face pass-face-front"/);
  assert.match(login, /class="pass-face pass-face-back"/);
  assert.match(login, /class="pass-cover" aria-label="公开演示凭据"/);
  assert.match(login, /class="login-art"/);
  assert.match(login, /data-pass-parallax/);
  assert.match(login, /id="login-submit" class="button primary login-submit"/);
  assert.match(login, /class="login-input"/);
  assert.match(login, /class="status-bar login-feedback-status"/);
  assert.match(login, /class="field-error-icon"/);
  const issuedMarkup = login.slice(login.indexOf('id="pass-issued"'), login.indexOf('data-model-slot="pass"'));
  assert.match(issuedMarkup, /id="login-success" tabindex="-1">旅人通行证/);
  assert.match(issuedMarkup, /<dt>持证旅人<\/dt>\s*<dd>wuhan-demo<\/dd>/);
  assert.match(issuedMarkup, /id="issued-stamp"[^>]*aria-label="已签发"/);
  assert.match(issuedMarkup, /href="scenery\.html">开启江城之旅/);
  assert.doesNotMatch(issuedMarkup, /当前登录状态|✓/);
  for (const script of ["motion", "time-of-day", "status", "pass-flip", "login"]) {
    assert.match(login, new RegExp(`js/${script}\\.js`));
  }
  assert.doesNotMatch(login, /type="module"/);
});

test("索引校验器确认摘要可见，关键词和别名来自正文或寻景搜索字段", async () => {
  const checker = await import("../check-data.mjs?guide-login-test");
  const source = read("js/data.js");
  const sandbox = { window: {} };
  sandbox.window.window = sandbox.window;
  vm.runInNewContext(source, sandbox, { filename: "js/data.js" });
  const entries = sandbox.window.JIANGCHENG_DATA;
  const documents = new Map();
  for (const entry of entries) documents.set(entry.path, read(entry.path));

  assert.deepEqual(checker.validateEntries(entries, documents), []);

  const drifted = structuredClone(entries);
  drifted[0].summary = "索引中漂移的摘要";
  drifted[0].keywords.push("隐藏关键词");
  drifted[0].aliases.push("Hidden Alias");
  const failures = checker.validateEntries(drifted, documents);
  assert.ok(failures.some(failure => /摘要漂移/.test(failure) && /scenery\.html#place-tower/.test(failure)));
  assert.ok(failures.some(failure => /关键词漂移/.test(failure) && /隐藏关键词/.test(failure)));
  assert.ok(failures.some(failure => /别名漂移/.test(failure) && /Hidden Alias/.test(failure)));
});

test("索引校验器不把隐藏文本当作可见内容", async () => {
  const checker = await import("../check-data.mjs?guide-visible-text-test");
  const html = `
    <article id="entry">
      <h2>可见标题</h2>
      <p>可见摘要</p>
      <p hidden>隐藏关键词</p>
      <p aria-hidden="true">装饰别名</p>
      <p class="visually-hidden">读屏补充</p>
      <script>脚本关键词</script>
    </article>`;
  const text = checker.visibleText(html);
  assert.match(text, /可见标题/);
  assert.match(text, /可见摘要/);
  for (const hidden of ["隐藏关键词", "装饰别名", "读屏补充", "脚本关键词"]) {
    assert.doesNotMatch(text, new RegExp(hidden));
  }
});




