import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

class FakeEventTarget {
  constructor() {
    this.listeners = new Map();
  }
  addEventListener(type, listener) {
    this.listeners.set(type, [...(this.listeners.get(type) || []), listener]);
  }
  removeEventListener(type, listener) {
    this.listeners.set(type, (this.listeners.get(type) || []).filter(item => item !== listener));
  }
  emit(type, detail = {}) {
    for (const listener of this.listeners.get(type) || []) listener({ type, ...detail });
  }
}

function createUi() {
  const make = () => ({
    hidden: true,
    disabled: false,
    textContent: "",
    value: "0",
    attributes: {},
    dataset: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(type, listener) { this.listeners ??= {}; this.listeners[type] = listener; },
    click() { this.listeners?.click?.({ preventDefault() {} }); },
    input() { this.listeners?.input?.({ target: this }); }
  });
  const ui = {
    root: make(),
    controls: make(),
    play: make(),
    seek: make(),
    current: make(),
    duration: make(),
    fullscreen: make(),
    status: make(),
    retry: make()
  };
  ui.root.requestFullscreen = () => Promise.resolve();
  return ui;
}

function createVideo() {
  const video = new FakeEventTarget();
  Object.assign(video, {
    controls: true,
    paused: true,
    ended: false,
    currentTime: 0,
    duration: 6.984,
    error: null,
    playCalls: 0,
    pauseCalls: 0,
    loadCalls: 0,
    frameCallback: null,
    play() {
      this.playCalls += 1;
      this.paused = false;
      this.emit("play");
      return Promise.resolve();
    },
    pause() {
      this.pauseCalls += 1;
      this.paused = true;
      this.emit("pause");
    },
    load() { this.loadCalls += 1; },
    requestVideoFrameCallback(callback) {
      this.frameCallback = callback;
      return 7;
    },
    cancelVideoFrameCallback() { this.frameCallback = null; }
  });
  return video;
}

function loadPlayer(overrides = {}) {
  const source = fs.readFileSync(path.join(projectRoot, "js/media-player.js"), "utf8");
  const document = {
    hidden: false,
    listeners: new Map(),
    addEventListener(type, listener) { this.listeners.set(type, listener); },
    removeEventListener(type) { this.listeners.delete(type); },
    dispatch(type) { this.listeners.get(type)?.({ type }); },
    fullscreenElement: null,
    exitFullscreen() { this.fullscreenElement = null; }
  };
  const window = {
    document,
    addEventListener() {},
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    location: { protocol: "file:", origin: "null" },
    URL: {
      createObjectURL: () => "blob:local",
      revokeObjectURL() {}
    },
    ...overrides.window
  };
  window.window = window;
  vm.runInNewContext(source, {
    window,
    document,
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    URL
  }, { filename: "js/media-player.js" });
  return { player: window.JiangchengMediaPlayer, document };
}

test("播放器完整初始化后才隐藏原生控件", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  const instance = player.create(video, ui);
  assert.equal(video.controls, false);
  assert.equal(ui.controls.hidden, false);
  assert.equal(instance.enhanced, true);
});

test("封面播放入口复用播放器并移交键盘焦点，短片时长按秒取整", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  const cover = { hidden: true, addEventListener(type, fn) { this[type] = fn; } };
  ui.root.querySelector = selector => selector === "[data-player-start]" ? cover : null;
  let focused = false;
  ui.play.focus = () => { focused = true; };
  player.create(video, ui);
  assert.equal(cover.hidden, false);
  cover.click();
  assert.equal(focused, true);
  assert.equal(video.playCalls, 1);
  video.emit("loadedmetadata");
  assert.equal(ui.duration.textContent, "0:07");
  assert.equal(Number(ui.seek.max), 6.984);
});

test("播放器未收到真实媒体事件时保持未加载状态", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  player.create(video, ui);
  assert.equal(ui.status.textContent, "影像未加载");
  assert.equal(ui.status.dataset.state, "idle");
  assert.equal(ui.root.dataset.playerState, "idle");
  assert.notEqual(ui.status.textContent, "影像已就绪");
});

test("播放器只在真实元数据或可播放事件后进入就绪态", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  player.create(video, ui);
  video.emit("loadedmetadata");
  assert.equal(ui.status.textContent, "影像已就绪");
  assert.equal(ui.status.dataset.state, "ready");

  const secondVideo = createVideo();
  const secondUi = createUi();
  player.create(secondVideo, secondUi);
  secondVideo.emit("canplay");
  assert.equal(secondUi.status.textContent, "影像已就绪");
  assert.equal(secondUi.status.dataset.state, "ready");
});

test("增强初始化失败时恢复原生控件", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  ui.fullscreen.requestFullscreen = null;
  ui.root.requestFullscreen = null;
  assert.throws(() => player.create(video, ui, { requireFullscreen: true }));
  assert.equal(video.controls, true);
  assert.equal(ui.controls.hidden, true);
});

test("播放、暂停、时间和真实进度跟随媒体事件", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  player.create(video, ui);
  ui.play.click();
  assert.equal(video.playCalls, 1);
  assert.notEqual(ui.root.dataset.playing, "true");
  video.emit("playing");
  assert.equal(ui.root.dataset.playing, "true");
  assert.equal(ui.play.textContent, "暂停");
  video.currentTime = 2.5;
  video.emit("timeupdate");
  assert.equal(ui.current.textContent, "0:02");
  assert.equal(ui.seek.value, "2.5");
  video.emit("pause");
  assert.equal(ui.play.textContent, "播放");
  assert.equal(video.frameCallback, null);
});

test("拖动后核对实际位置，定位失败时恢复原生控件", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  player.create(video, ui);
  ui.seek.value = "3.2";
  ui.seek.input();
  assert.equal(video.currentTime, 3.2);
  video.currentTime = 0;
  video.emit("seeked");
  assert.equal(ui.seek.disabled, true);
  assert.equal(video.controls, true);
  assert.match(ui.status.textContent, /定位/);
});

test("媒体未加载时禁用定位，元数据就绪后启用", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  video.readyState = 0;
  video.duration = Number.NaN;
  const ui = createUi();
  player.create(video, ui);
  assert.equal(ui.seek.disabled, true);
  assert.equal(video.loadCalls, 0);
  video.duration = 6.984;
  video.readyState = 1;
  video.emit("loadedmetadata");
  assert.equal(ui.seek.disabled, false);
  ui.seek.value = "3.2";
  ui.seek.input();
  assert.equal(video.currentTime, 3.2);
});

test("HTTP 同源定位失败时按需下载 Blob 并恢复目标位置", async () => {
  const fetched = [];
  const revoked = [];
  const blob = { size: 1024 };
  const { player } = loadPlayer({
    window: {
      location: { protocol: "http:", origin: "http://127.0.0.1:8765" },
      fetch: async url => {
        fetched.push(url);
        return { ok: true, blob: async () => blob };
      },
      URL: {
        createObjectURL: value => {
          assert.equal(value, blob);
          return "blob:recovered";
        },
        revokeObjectURL: url => revoked.push(url)
      }
    }
  });
  const video = createVideo();
  let source = "http://127.0.0.1:8765/assets/media/wuhan-timelapse-480p.mp4";
  Object.defineProperty(video, "src", {
    get: () => source,
    set: value => { source = value; }
  });
  Object.defineProperty(video, "currentSrc", {
    get: () => source
  });
  const ui = createUi();
  const instance = player.create(video, ui);

  ui.seek.value = "3.2";
  ui.seek.input();
  video.currentTime = 0;
  video.emit("seeked");
  await new Promise(resolve => setImmediate(resolve));

  assert.deepEqual(fetched, ["http://127.0.0.1:8765/assets/media/wuhan-timelapse-480p.mp4"]);
  assert.equal(source, "blob:recovered");
  assert.equal(video.loadCalls, 1);
  assert.equal(ui.seek.disabled, false);
  assert.match(ui.status.textContent, /重新加载/);

  video.emit("loadedmetadata");
  assert.equal(video.currentTime, 3.2);
  video.emit("seeked");
  assert.equal(instance.enhanced, true);
  assert.equal(video.controls, false);
  assert.equal(ui.status.textContent, "影像已就绪");
  assert.equal(ui.status.dataset.state, "ready");

  instance.dispose();
  assert.deepEqual(revoked, ["blob:recovered"]);
});

test("Blob 恢复失败时释放对象地址并恢复原生控件", async () => {
  const revoked = [];
  const { player } = loadPlayer({
    window: {
      location: { protocol: "http:", origin: "http://127.0.0.1:8765" },
      fetch: async () => ({ ok: true, blob: async () => ({ size: 10 }) }),
      URL: {
        createObjectURL: () => "blob:failed",
        revokeObjectURL: url => revoked.push(url)
      }
    }
  });
  const video = createVideo();
  Object.defineProperty(video, "src", { value: "", writable: true });
  Object.defineProperty(video, "currentSrc", { value: "http://127.0.0.1:8765/media.mp4" });
  const ui = createUi();
  const instance = player.create(video, ui);
  ui.seek.value = "2";
  ui.seek.input();
  video.currentTime = 0;
  video.emit("seeked");
  await new Promise(resolve => setImmediate(resolve));
  video.error = { code: 4 };
  video.emit("error");

  assert.deepEqual(revoked, ["blob:failed"]);
  assert.equal(instance.enhanced, false);
  assert.equal(video.controls, true);
  assert.match(ui.status.textContent, /原生控件/);
});

test("页面隐藏时暂停，返回后不自动恢复", () => {
  const { player, document } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  player.create(video, ui);
  ui.play.click();
  document.hidden = true;
  document.dispatch("visibilitychange");
  assert.equal(video.paused, true);
  document.hidden = false;
  document.dispatch("visibilitychange");
  assert.equal(video.paused, true);
  assert.equal(video.playCalls, 1);
});

test("错误状态提供重试并重新加载当前源", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const ui = createUi();
  player.create(video, ui);
  video.error = { code: 4 };
  video.emit("error");
  assert.equal(ui.retry.hidden, false);
  assert.match(ui.status.textContent, /失败/);
  ui.retry.click();
  assert.equal(video.loadCalls, 1);
  assert.equal(ui.retry.hidden, true);
});

test("所有 source 不可用时也显示失败提示并可重试", () => {
  const { player } = loadPlayer();
  const video = createVideo();
  const source = new FakeEventTarget();
  video.querySelectorAll = () => [source];
  const ui = createUi();
  player.create(video, ui);
  source.emit("error");
  assert.equal(ui.retry.hidden, false);
  assert.match(ui.status.textContent, /失败/);
  ui.retry.click();
  assert.equal(video.loadCalls, 1);
});

test("时间格式保持分秒且不显示无效小时", () => {
  const { player } = loadPlayer();
  assert.equal(player.formatTime(0), "0:00");
  assert.equal(player.formatTime(65.9), "1:05");
  assert.equal(player.formatTime(3661), "61:01");
});
