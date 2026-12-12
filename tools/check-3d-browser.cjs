"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { setTimeout: wait } = require("node:timers/promises");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.JIANGCHENG_PLAYWRIGHT_PATH || "playwright-core");

const root = path.resolve(__dirname, "..");
const evidence = path.resolve(root, process.env.JIANGCHENG_3D_EVIDENCE || "reports/3d-finalization");
const chrome = process.env.JIANGCHENG_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const edge = process.env.JIANGCHENG_EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const files = { index: "river", scenery: "tower", culture: "culture-bridge", food: "bowl", login: "pass", guide: "kiosk" };
const fallback = { index: ".scene-map", scenery: ".place-media img", culture: "[data-bridge-figure] svg", food: ".bowl-fallback img", login: ".pass-face-front", guide: "#guide-kiosk img" };
const widths = [1440, 1024, 768, 390, 345];
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4", ".webm": "video/webm" };

function startServer() {
  const server = http.createServer((req, res) => {
    const name = path.resolve(root, "." + decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname));
    if (!name.startsWith(root + path.sep) || !fs.existsSync(name) || !fs.statSync(name).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", mime[path.extname(name)] || "application/octet-stream");
    fs.createReadStream(name).pipe(res);
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function startEdge() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "jiangcheng-edge-"));
  const processHandle = spawn(edge, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run",
    "--no-default-browser-check", "--no-proxy-server", "--disable-background-networking",
    "--disable-features=msEdgeUpdateLaunchServicesPreferredVersion", "about:blank"
  ], { windowsHide: true, stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let attempt = 0; attempt < 120 && !fs.existsSync(portFile); attempt++) await wait(50);
  const port = fs.readFileSync(portFile, "utf8").split(/\r?\n/)[0];
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  return { browser, close: async () => { await browser.close(); processHandle.kill(); } };
}

function urlFor(name, origin, prototype = false) {
  const pathname = name + ".html";
  const base = origin === "file" ? pathToFileURL(path.join(root, pathname)).href : origin + "/" + pathname;
  if (!prototype) return base;
  return base + (name === "guide" ? "?prototype=svg" : "?prototype=3d");
}

async function openPage(browser, name, origin, options = {}) {
  const { width = 1440, dpr = 1, reduced = false, disabled = false, prototype = false, slow = false } = options;
  const context = await browser.newContext({
    viewport: { width, height: width < 500 ? 844 : 900 }, deviceScaleFactor: dpr,
    reducedMotion: reduced ? "reduce" : "no-preference", isMobile: width < 500, hasTouch: width < 500
  });
  await context.addInitScript(({ disabled, slow }) => {
    const nativeContext = HTMLCanvasElement.prototype.getContext;
    window.__webgl = { attempts: 0, contexts: 0, deletes: 0, vertexArrayDeletes: 0, programDeletes: 0 };
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      if (kind !== "webgl2") return nativeContext.call(this, kind, ...args);
      window.__webgl.attempts++;
      if (disabled) return null;
      const value = nativeContext.call(this, kind, ...args);
      if (!value) return null;
      window.__webgl.contexts++;
      window.__testGL = value;
      const info = value.getExtension("WEBGL_debug_renderer_info");
      if (info) window.__webgl.renderer = value.getParameter(info.UNMASKED_RENDERER_WEBGL);
      return value;
    };
    const deleteBuffer = WebGL2RenderingContext.prototype.deleteBuffer;
    WebGL2RenderingContext.prototype.deleteBuffer = function (buffer) {
      window.__webgl.deletes++;
      return deleteBuffer.call(this, buffer);
    };
    for (const [method, counter] of [["deleteVertexArray", "vertexArrayDeletes"], ["deleteProgram", "programDeletes"]]) {
      const remove = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function (resource) {
        window.__webgl[counter]++;
        return remove.call(this, resource);
      };
    }
    const uniform4fv = WebGL2RenderingContext.prototype.uniform4fv;
    WebGL2RenderingContext.prototype.uniform4fv = function (location, data, ...args) {
      if (window.__watchedRipple && data[3] > 0 && !window.__watchedRipple.seen) {
        window.__watchedRipple.seen = performance.now() - window.__watchedRipple.started;
      }
      return uniform4fv.call(this, location, data, ...args);
    };
    window.addEventListener("pageshow", event => { window.__persisted = event.persisted; });
    window.__pageIdentity = Math.random();
    if (slow) {
      window.requestAnimationFrame = callback => setTimeout(() => callback(performance.now()), 31);
      window.cancelAnimationFrame = clearTimeout;
    }
  }, { disabled, slow });
  if (name === "guide") {
    await context.route("https://udify.app/**", route => route.fulfill({
      body: "<title>Local iframe test</title>", contentType: "text/html"
    }));
  }
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(urlFor(name, origin, prototype), { waitUntil: "domcontentloaded" });
  const slot = page.locator(`[data-model-slot="${files[name]}"]`);
  const expected = name === "guide" ? !prototype : prototype || name !== "login";
  if (expected) {
    if (name !== "index") {
      if (disabled) await slot.evaluate(node => node.scrollIntoView({ block: "center" }));
      else await slot.scrollIntoViewIfNeeded();
    }
    await page.waitForFunction(({ model, disabled }) => {
      const slot = document.querySelector(`[data-model-slot="${model}"]`);
      return disabled ? slot.dataset.webgl === "unsupported" : window.JiangchengGL?.getHost()?.getState().draws > 0;
    }, { model: files[name], disabled });
  }
  return { context, page, slot, errors, expected };
}

async function inspect(browser, name, origin, options = {}) {
  const { context, page, slot, errors, expected } = await openPage(browser, name, origin, options);
  try {
    const measurements = await page.evaluate(() => ({
      ...window.__webgl,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      broken: [...document.images].filter(img => img.complete && !img.naturalWidth).map(img => img.getAttribute("src")),
      state: window.JiangchengGL?.getHost()?.getState(),
      resources: window.JiangchengGL?.getResources()
    }));
    assert.equal(measurements.overflow, 0);
    assert.deepEqual(measurements.broken, []);
    assert.deepEqual(errors, []);
    if (options.width === 345) {
      measurements.header = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        return {
          wordmarkRight: rect(".masthead .wordmark").right, switchLeft: rect(".masthead .tod-switch").left,
          navRight: rect(".masthead nav").right, lastLinkRight: rect(".masthead nav a:last-child").right
        };
      });
      assert.ok(measurements.header.wordmarkRight <= measurements.header.switchLeft);
      assert.ok(measurements.header.lastLinkRight <= measurements.header.navRight + .5);
    }
    if (expected && !options.disabled) {
      assert.equal(measurements.contexts, 1);
      const canvas = slot.locator("canvas");
      const dimensions = await canvas.evaluate(element => ({
        buffer: [element.width, element.height], css: [element.clientWidth, element.clientHeight],
        pointerEvents: getComputedStyle(element).pointerEvents, aria: element.getAttribute("aria-hidden")
      }));
      assert.equal(dimensions.pointerEvents, "none");
      assert.equal(dimensions.aria, "true");
      dimensions.buffer.forEach((size, index) => assert.equal(size, Math.round(dimensions.css[index] * Math.min(options.dpr || 1, 2))));
      measurements.dimensions = dimensions;
    } else {
      assert.equal(measurements.contexts, 0);
      assert.equal(await page.locator(fallback[name]).first().isVisible(), true);
    }
    if (options.reduced && measurements.state) {
      assert.equal(measurements.state.running, false);
      assert.equal(await slot.getAttribute("tabindex"), null);
      const drawsFromOrbit = await slot.evaluate(node => {
        const host = JiangchengGL.getHost();
        const before = host.getState().draws;
        node.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
        return host.getState().draws - before;
      });
      assert.equal(drawsFromOrbit, 0);
    }
    if (options.screenshot) await page.screenshot({ path: path.join(evidence, options.screenshot) });
    return { page: name, ...options, scheme: origin === "file" ? origin : "http", ...measurements };
  } finally {
    await context.close();
  }
}

async function riverLifecycle(browser, origin) {
  const { context, page, slot, errors } = await openPage(browser, "index", origin, { dpr: 2 });
  try {
    const state = () => page.evaluate(() => JiangchengGL.getHost().getState());
    const canvas = slot.locator("canvas");
    const firstPhoto = await page.locator(".carousel-photo img").first().evaluate(image => new URL(image.currentSrc).pathname);
    assert.match(firstPhoto, /\/assets\/images\/carousel\/tower-720w\.webp$/);
    const before = await canvas.evaluate(node => [node.width, node.height]);
    await page.setViewportSize({ width: 1024, height: 820 });
    await page.waitForFunction(width => document.querySelector(".river-model canvas").width !== width, before[0]);
    const resized = await canvas.evaluate(node => [node.width, node.height]);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 820, mobile: false, deviceScaleFactor: 1 });
    await page.waitForFunction(() => document.querySelector(".river-model canvas").width === 1024);
    const dpr1 = await canvas.evaluate(node => [node.width,node.height]);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForFunction(() => !JiangchengGL.getHost().getState().running);
    const offscreen = await state();
    await page.waitForTimeout(240);
    assert.equal((await state()).frames, offscreen.frames);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(prior => JiangchengGL.getHost().getState().frames > prior, offscreen.frames);

    const visibilityProbe = await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
      return JiangchengGL.getHost().getState();
    });
    await page.waitForTimeout(210);
    assert.equal((await state()).frames, visibilityProbe.frames);
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForFunction(() => JiangchengGL.getHost().getState().running);

    const beforeLoss = await page.evaluate(() => {
      const resources = JiangchengGL.getResources();
      window.__lossExtension = window.__testGL.getExtension("WEBGL_lose_context");
      window.__lossExtension.loseContext();
      return resources;
    });
    await page.waitForFunction(() => JiangchengGL.getHost().getState().status === "lost");
    assert.equal(await canvas.isVisible(), false);
    assert.equal(await page.locator(".scene-map").isVisible(), true);
    assert.equal((await page.evaluate(() => JiangchengGL.getResources())).meshes, 0);
    await page.waitForTimeout(250);
    await page.evaluate(() => window.__lossExtension.restoreContext());
    await page.waitForFunction(() => JiangchengGL.getHost().getState().status === "ready");
    await page.waitForFunction(() => JiangchengGL.getHost().getState().running);
    assert.deepEqual(await page.evaluate(() => JiangchengGL.getResources()), beforeLoss);

    const beforeHistory = await page.evaluate(() => ({
      identity: window.__pageIdentity, frames: JiangchengGL.getHost().getState().frames
    }));
    const cacheMisses = [];
    cdp.on("Page.backForwardCacheNotUsed", event => {
      cacheMisses.push(event.notRestoredExplanations.map(item => item.reason));
    });
    await cdp.send("Page.enable");
    await page.goto(urlFor("food", origin), { waitUntil: "domcontentloaded" });
    await page.goBack({ waitUntil: "commit" });
    await page.waitForFunction(() => window.JiangchengGL?.getHost()?.getState().running);
    const history = await page.evaluate(() => ({
      persisted: window.__persisted, sameDocument: window.__pageIdentity, ...window.__webgl
    }));
    history.sameDocument = history.sameDocument === beforeHistory.identity;
    assert.equal(history.persisted && history.sameDocument, true, JSON.stringify(cacheMisses));
    assert.equal(history.contexts, 1);
    const disposals = await page.evaluate(() => {
      const host = JiangchengGL.getHost();
      const sameHost = JiangchengGL.mount(document.querySelector(".river-model"), () => { throw Error("duplicate"); }) === host;
      const rejectsSecondSlot = JiangchengGL.mount(document.body, () => {}) === null;
      window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
      return {
        ...window.__webgl, sameHost, rejectsSecondSlot, state: host.getState(),
        remainingCanvases: document.querySelectorAll(".model-canvas").length
      };
    });
    assert.equal(disposals.sameHost && disposals.rejectsSecondSlot, true);
    assert.equal(disposals.state.status, "disposed");
    assert.equal(disposals.remainingCanvases, 0);
    assert.equal(disposals.deletes, beforeLoss.meshes);
    assert.equal(disposals.vertexArrayDeletes, beforeLoss.meshes);
    assert.equal(disposals.programDeletes, beforeLoss.programs);
    assert.deepEqual(errors, []);
    return { firstPhoto, before, resized, dpr1, offscreen, hidden: visibilityProbe, beforeLoss, history, cacheMisses, disposals, errors };
  } finally {
    await context.close();
  }
}

async function degraded(browser, origin) {
  const { context, page, slot } = await openPage(browser, "index", origin, { dpr: 2, slow: true });
  try {
    const levels = [];
    for (let level = 1; level <= 4; level++) {
      await page.waitForFunction(value => JiangchengGL.getHost().getState().level === value, level);
      levels.push(await slot.locator("canvas").evaluate(canvas => ({
        ...JiangchengGL.getHost().getState(), dpr: canvas.width / canvas.clientWidth
      })));
    }
    assert.deepEqual(levels.map(item => item.dpr), [2, 1.5, 1, 1]);
    await page.waitForTimeout(180);
    const last = await page.evaluate(() => JiangchengGL.getHost().getState());
    assert.equal(last.frames, levels.at(-1).frames);
    assert.equal(last.running, false);
    return levels;
  } finally {
    await context.close();
  }
}

async function themes(browser, origin) {
  const { context, page } = await openPage(browser, "index", origin);
  try {
    const state = () => page.evaluate(() => JiangchengScene.instance.getState());
    const dots = page.locator(".carousel-dots button");
    const snapshots = [];
    for (let index = 0; index < 5; index++) {
      await dots.nth(index).click();
      await page.waitForFunction(index => JiangchengScene.instance.getState().index === index, index);
      await page.waitForTimeout(650);
      snapshots.push(await state());
      await page.screenshot({ path: path.join(evidence, `river-theme-${index + 1}.jpg`), quality: 86 });
    }
    await page.locator('[data-mode="night"]').click();
    await page.waitForTimeout(650);
    const manual = await state();
    await page.evaluate(() => {
      window.__watchedRipple = { started: performance.now() };
      dispatchEvent(new CustomEvent("jiangcheng:carousel-change", { detail: { index: 0, source: "auto" } }));
    });
    const automatic = await state();
    assert.equal(automatic.tod, "night");
    assert.deepEqual(automatic.camera, manual.camera);
    assert.deepEqual(automatic.boat, manual.boat);
    await page.waitForFunction(() => window.__watchedRipple.seen);
    const rippleDelay = await page.evaluate(() => window.__watchedRipple.seen);
    assert.ok(rippleDelay >= 240 && rippleDelay < 600, String(rippleDelay));
    await page.screenshot({ path: path.join(evidence, "river-night.jpg"), quality: 86 });
    await page.waitForTimeout(2090);
    await page.evaluate(() => { window.__watchedRipple = { started: performance.now() }; });
    await page.mouse.move(569, 545);
    await page.waitForFunction(() => window.__watchedRipple.seen);
    const pointerRippleDelay = await page.evaluate(() => window.__watchedRipple.seen);
    assert.ok(pointerRippleDelay < 200, String(pointerRippleDelay));
    await page.locator('[data-mode="auto"]').click();
    assert.equal((await state()).tod, "day");
    await page.evaluate(() => window.scrollTo(0, 355));
    await page.waitForFunction(() => JiangchengScene.instance.getState().cameraProgress > .35);
    const scroll = await state();
    await page.evaluate(() => dispatchEvent(new CustomEvent("jiangcheng:carousel-change", { detail: { index: 2, source: "manual" } })));
    assert.equal((await state()).cameraOwner, "scroll");
    await page.waitForTimeout(620);
    await page.screenshot({ path: path.join(evidence, "river-scroll.jpg"), quality: 86 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('.hero-actions a[href="#explore"]').click();
    await page.waitForFunction(() => location.hash === "#explore" && scrollY > 500);
    return { snapshots, manual, automatic, scroll, rippleDelay, pointerRippleDelay };
  } finally {
    await context.close();
  }
}

async function stability(browser) {
  const { context, page, errors } = await openPage(browser, "index", "file", { dpr: 2 });
  try {
    const samples = [];
    const cdp = await context.newCDPSession(page);
    const start = Date.now();
    for (let index = 0; index <= 10; index++) {
      await wait(Math.max(0, start + index * 60000 - Date.now()));
      await cdp.send("HeapProfiler.collectGarbage");
      const data = await page.evaluate(() => {
        const canvas = document.querySelector(".river-model canvas");
        return {
          state: JiangchengGL.getHost().getState(), resources: JiangchengGL.getResources(),
          heap: performance.memory.usedJSHeapSize, dpr: devicePixelRatio, canvas: [canvas.width, canvas.height]
        };
      });
      const sample = { seconds: (Date.now() - start) / 1000, ...data, ...await cdp.send("Memory.getDOMCounters") };
      const previous = samples.at(-1);
      if (previous) sample.fps = Number(((sample.state.frames - previous.state.frames) / (sample.seconds - previous.seconds)).toFixed(2));
      samples.push(sample);
      console.log(JSON.stringify(sample));
      assert.deepEqual(sample.resources, samples[0].resources);
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(evidence, "river-stability-10min.json"), JSON.stringify({
      browser: browser.version(), mode: "Chrome file:// 1440px DPR2", heapAfterGc: true, errors, samples
    }, null, 2));
  } finally { await context.close(); }
}

(async () => {
  fs.mkdirSync(evidence, { recursive: true });
  const server = await startServer();
  let chromeBrowser;
  let edgeBrowser;
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    chromeBrowser = await chromium.launch({
      executablePath: chrome, ignoreDefaultArgs: ["--disable-back-forward-cache"], args: ["--enable-precise-memory-info"]
    });
    if (process.argv.includes("--stability")) return await stability(chromeBrowser);
    const matrix = [];
    for (const width of widths) {
      for (const name of Object.keys(files)) {
        const screenshot = name === "index" ? `river-${width}.jpg` : undefined;
        matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, name, origin, { width, dpr: width <= 768 ? 2 : 1, screenshot }) });
      }
      for (const name of ["login", "guide"]) {
        const screenshot = width === 345 ? `q08-${name}-345.jpg` : undefined;
        matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, name, origin, {
          width, dpr: width <= 768 ? 2 : 1, prototype: true, screenshot
        }) });
      }
    }
    for (const name of Object.keys(files)) {
      matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, name, "file") });
    }
    matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, "index", "file", { width: 390, dpr: 2, reduced: true, screenshot: "river-reduced.jpg" }) });
    matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, "index", origin, { disabled: true, screenshot: "river-no-webgl.jpg" }) });
    matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, "index", origin, { width: 390, dpr: 3 }) });
    matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, "scenery", "file", { reduced: true }) });
    for (const name of ["scenery", "culture", "food", "login", "guide"]) {
      matrix.push({ browser: "Chrome", ...await inspect(chromeBrowser, name, origin, {
        width: 390, disabled: true, prototype: name === "login"
      }) });
    }
    const lifecycle = await riverLifecycle(chromeBrowser, origin);
    const slowFrames = await degraded(chromeBrowser, origin);
    const riverThemes = await themes(chromeBrowser, origin);
    edgeBrowser = await startEdge();
    for (const scheme of [origin, "file"]) {
      for (const name of Object.keys(files)) {
        matrix.push({ browser: "Edge", ...await inspect(edgeBrowser.browser, name, scheme) });
      }
    }
    fs.writeFileSync(path.join(evidence, "browser.json"), JSON.stringify({
      chrome: chromeBrowser.version(), edge: edgeBrowser.browser.version(), matrix, lifecycle, slowFrames, riverThemes
    }, null, 2));
    console.log(`${matrix.length} 组页面检查。首页上下文恢复、布局变化、静帧降级与主题仲裁通过。`);
  } finally {
    await edgeBrowser?.close();
    await chromeBrowser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
