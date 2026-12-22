"use strict";

(() => {
  const HOLD_MS = 5000;
  const SWITCH_MS = 400;
  const PREPARE_MS = 2000;
  const INTENT_KEY = "jiangcheng-carousel-autoplay";
  const REDUCED_KEY = "jiangcheng-carousel-reduced-opt-in";
  const pad = value => String(value).padStart(2, "0");

  function create(options) {
    const { root, stage, slides, topics, dots, motion, toggleButton, progress, pin, tape } = options;
    const count = slides.length;
    const causes = new Set();
    const state = { index: 0, candidate: null, phase: "holding", failedIndex: null, intent: false };
    let reduced = motion.reduced();
    let elapsed = 0;
    let requestId = 0;
    let frame = null;
    let disposed = false;
    let gesture = null;
    let skipCardClick = false;

    function read(key) {
      try { return options.storage?.getItem(key); }
      catch { return null; }
    }

    function write(key, value) {
      try { options.storage?.setItem(key, value); }
      catch { /* 存储不可用时仍保留本页操作。 */ }
    }

    function restoreIntent() {
      return read(INTENT_KEY) !== "off" && (!reduced || read(REDUCED_KEY) === "yes");
    }

    function applyProgress() {
      const percent = Math.min(100, Math.round(elapsed * 100 / HOLD_MS));
      if (progress.getAttribute("aria-valuenow") === String(percent)) return;
      progress.style.setProperty("--carousel-progress", String(percent / 100));
      progress.setAttribute("aria-valuenow", String(percent));
    }

    function applyToggle() {
      toggleButton.setAttribute("aria-pressed", String(state.intent));
      toggleButton.setAttribute("aria-label", state.intent ? "暂停自动播放" : "开启自动播放");
      toggleButton.textContent = state.intent ? "暂停" : "播放";
      applyProgress();
    }

    function applySelection() {
      const half = Math.floor(count / 2);
      slides.forEach((slide, index) => {
        slide.dataset.slot = String((index - state.index + count + half) % count - half);
        slide.setAttribute("aria-hidden", String(index !== state.index));
      });
      topics.forEach((topic, index) => {
        topic.hidden = index !== state.index;
        topic.setAttribute("aria-hidden", String(topic.hidden));
      });
      dots.forEach((dot, index) => {
        if (index === state.index) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
      options.position.textContent = `${pad(state.index + 1)} / ${pad(count)}`;
      root.dataset.index = String(state.index);
    }

    function transition(name, pinState, tapeState) {
      root.dataset.phase = state.phase;
      root.dataset.transition = name;
      if (pin) {
        pin.dataset.state = pinState;
        pin.dataset.currentIndex = String(state.index);
      }
      if (tape) tape.dataset.tapeState = tapeState;
    }

    // 切换分为预解码和展示。只有最后一次请求可以更新画面。
    function finish() {
      requestId++;
      elapsed = 0;
      state.candidate = null;
      state.phase = "holding";
      transition(reduced ? "static" : "settled", "current", "attached");
    }

    function fail(message) {
      state.failedIndex = state.candidate;
      finish();
      options.error.hidden = false;
      options.status.textContent = message;
      schedule();
    }

    function prepare(index, source) {
      const id = ++requestId;
      state.candidate = index;
      state.phase = "switching";
      transition("preparing", "preparing", "lifting");
      Promise.resolve(options.prepare(index)).then(() => {
        if (disposed || id !== requestId) return;
        const previous = state.index;
        state.index = index;
        state.candidate = null;
        elapsed = 0;
        applySelection();
        transition("switching", "moving", "attaching");
        // 自动切换不打断读屏，仅播报主动选择。
        if (source !== "auto") {
          options.status.textContent = slides[index].getAttribute("aria-label") || options.position.textContent;
        }
        if (reduced) finish();
        options.eventTarget.dispatchEvent(new window.CustomEvent("jiangcheng:carousel-change", {
          detail: { index, previous, source }
        }));
        schedule();
      }, () => {
        if (!disposed && id === requestId) fail("下一张图片暂时无法显示，已保留当前内容。");
      });
    }

    function request(index, source = "manual") {
      if (disposed) return;
      index = ((index % count) + count) % count;
      state.failedIndex = null;
      options.error.hidden = true;
      elapsed = 0;
      applyProgress();
      if (index === state.index) finish();
      else prepare(index, source);
      schedule();
    }

    function onFrame(delta) {
      elapsed += delta;
      if (state.phase === "holding") {
        if (elapsed >= HOLD_MS) request(state.index + 1, "auto");
        else applyProgress();
      } else if (state.candidate === null && elapsed >= SWITCH_MS) {
        finish();
        schedule();
      } else if (state.candidate !== null && elapsed >= PREPARE_MS) {
        fail("下一张图片加载超时，已保留当前内容。");
      }
    }

    function schedule() {
      const playing = state.intent && !causes.size && state.failedIndex === null;
      const active = !disposed && !options.document.hidden && (state.phase === "switching" || playing);
      if (active && !frame) frame = motion.raf("carousel", onFrame);
      if (!active && frame) {
        frame.dispose();
        frame = null;
      }
    }

    function setIntent(enabled) {
      state.intent = Boolean(enabled);
      write(REDUCED_KEY, reduced && state.intent ? "yes" : "no");
      write(INTENT_KEY, state.intent ? "on" : "off");
      if (state.phase === "holding") elapsed = 0;
      applyToggle();
      schedule();
    }

    function addCause(cause) {
      causes.add(cause);
      // 离屏只是暂停，不是网络失败。未完成的解码可在返回后重新开始。
      if (cause === "hidden" || cause === "outOfView" || cause === "topic") {
        if (state.phase === "switching") finish();
      }
      schedule();
    }

    function removeCause(cause) {
      causes.delete(cause);
      schedule();
    }

    function bindControls() {
      const current = () => state.candidate ?? state.index;
      options.previousButton.addEventListener("click", () => request(current() - 1));
      options.nextButton.addEventListener("click", () => request(current() + 1));
      dots.forEach((dot, index) => dot.addEventListener("click", () => request(index)));
      toggleButton.addEventListener("click", () => {
        causes.delete("focus");
        causes.delete("hover");
        setIntent(!state.intent);
      });
      options.retryButton.addEventListener("click", () => {
        if (state.failedIndex !== null) request(state.failedIndex, "retry");
      });
      root.addEventListener("keydown", event => {
        const targets = { ArrowLeft: current() - 1, ArrowRight: current() + 1, Home: 0, End: count - 1 };
        if (!Object.hasOwn(targets, event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        request(targets[event.key]);
      });
      const hoverArea = root.querySelector?.("[data-carousel-hover]") || root;
      hoverArea.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") addCause("hover");
      });
      hoverArea.addEventListener("pointerleave", () => removeCause("hover"));
      stage.addEventListener("click", event => {
        if (skipCardClick) return;
        const index = slides.indexOf(event.target.closest("[data-carousel-slide]"));
        if (index !== -1 && index !== state.index) request(index);
      });
      root.addEventListener("focusin", event => {
        if (event.target.matches?.(":focus-visible") !== false) addCause("focus");
      });
      root.addEventListener("focusout", () => removeCause("focus"));
      for (const topic of topics) {
        topic.addEventListener("focusin", () => addCause("topic"));
        topic.addEventListener("focusout", () => removeCause("topic"));
        topic.addEventListener("pointerenter", event => {
          if (event.pointerType === "mouse") addCause("reading");
        });
        topic.addEventListener("pointerleave", () => removeCause("reading"));
      }

      // 全幅构图的文字在图层上方，横滑也监听那里；链接和按键保留原生交互。
      const gestureTarget = options.gestureTarget || root;
      gestureTarget.addEventListener("pointerdown", event => {
        skipCardClick = false;
        if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
        if (event.target?.closest?.("a,button")) return;
        gesture = { x: event.clientX, y: event.clientY, id: event.pointerId };
        addCause("touch");
      });
      gestureTarget.addEventListener("pointerup", event => {
        if (!gesture || gesture.id !== event.pointerId) return;
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        const threshold = Math.max(50, (root.clientWidth || 0) * 0.12);
        gesture = null;
        removeCause("touch");
        if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy)) {
          skipCardClick = true;
          request(current() + (dx < 0 ? 1 : -1));
        }
      });
      gestureTarget.addEventListener("pointercancel", () => {
        gesture = null;
        removeCause("touch");
      });
      options.document.addEventListener("visibilitychange", () => {
        if (options.document.hidden) addCause("hidden");
        else removeCause("hidden");
      });
    }

    state.intent = restoreIntent();
    applySelection();
    finish();
    applyToggle();
    bindControls();
    schedule();
    const stopVisibility = motion.observeVisibility(root, visible => {
      if (visible) removeCause("outOfView");
      else addCause("outOfView");
    });
    const stopReduced = motion.onReduced(value => {
      reduced = value;
      if (value) write(REDUCED_KEY, "no");
      state.intent = restoreIntent();
      finish();
      applyToggle();
      schedule();
    });

    return {
      request, setIntent, addCause, removeCause,
      getState: () => ({ ...state, causes: [...causes] }),
      dispose() {
        disposed = true;
        stopVisibility();
        stopReduced();
        schedule();
      }
    };
  }

  window.JiangchengCarousel = { create };
  if (typeof document === "undefined") return;
  const root = document.querySelector("[data-carousel]");
  if (!root || !window.JiangchengMotion) return;
  document.documentElement.classList.remove("no-js");

  const slides = [...root.querySelectorAll("[data-carousel-slide]")];
  const find = name => root.querySelector(`[data-carousel-${name}]`);
  let storage;
  try { storage = window.sessionStorage; }
  catch { /* file: 或受限窗口可能在访问属性时直接抛出异常。 */ }

  async function prepare(index) {
    let image = slides[index].querySelector("img");
    if (!image) return;
    for (const source of slides[index].querySelectorAll("source[data-srcset]")) {
      if (!source.srcset) source.srcset = source.dataset.srcset;
    }
    if (image.dataset.src && image.getAttribute("src") !== image.dataset.src) image.src = image.dataset.src;
    if (image.complete && !image.naturalWidth) {
      // 对失败的图片重新发起请求，而不是反复解码同一张坏图。
      const retry = image.cloneNode(true);
      image.replaceWith(retry);
      image = retry;
    }
    return image.decode();
  }

  window.JiangchengCarousel.instance = create({
    root, slides, storage, document, prepare,
    gestureTarget: root.closest(".hero"),
    eventTarget: window,
    motion: window.JiangchengMotion,
    stage: root.querySelector(".carousel-stage"),
    topics: [...document.querySelectorAll("[data-carousel-topic]")],
    dots: [...root.querySelectorAll("[data-carousel-dot]")],
    pin: find("pin"),
    tape: find("tape"),
    previousButton: find("previous"),
    nextButton: find("next"),
    toggleButton: find("toggle"),
    position: find("position"),
    progress: find("progress"),
    status: find("status"),
    error: find("error"),
    retryButton: find("retry")
  });
})();
