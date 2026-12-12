"use strict";

(() => {
  const HOLD_MS = 3000;
  const SWITCH_MS = 400;
  const PREPARE_MS = 2000;
  const HOVER_MS = 110;
  const INTENT_KEY = "jiangcheng-carousel-autoplay";
  const REDUCED_KEY = "jiangcheng-carousel-reduced-opt-in";

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function readStored(storage, key) {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStored(storage, key, value) {
    try {
      storage.setItem(key, value);
    } catch {
      // 存储受限时保留当页意图。
    }
  }

  function create(options) {
    const motion = options.motion;
    const count = options.slides.length;
    const causes = new Set();
    const state = {
      index: 0,
      candidate: null,
      phase: "holding",
      intent: false,
      failedIndex: null,
      elapsed: 0,
      switchElapsed: 0,
      requestId: 0
    };
    let reduced = motion.reduced();
    let frameHandle = null;
    let disposed = false;
    let gesture = null;
    let skipCardClick = false;
    let hoveredIndex = -1;
    let hoverTimer;
    let toggleFocusExempt = false;

    function canAdvance() {
      const activeCauses = [...causes].filter(cause => !(cause === "focus" && toggleFocusExempt));
      return state.intent && activeCauses.length === 0 && state.failedIndex === null && !options.document.hidden;
    }

    function applyToggle() {
      options.toggleButton.setAttribute("aria-pressed", String(state.intent));
      options.toggleButton.setAttribute(
        "aria-label",
        state.intent ? "暂停自动播放" : "开启自动播放"
      );
      options.toggleButton.textContent = state.intent ? "暂停" : "播放";
    }

    function applyProgress() {
      const value = Math.min(1, state.elapsed / HOLD_MS);
      options.progress.style?.setProperty("--carousel-progress", value.toFixed(4));
      options.progress.setAttribute("aria-valuenow", String(Math.round(value * 100)));
    }

    function setPin(value) {
      if (!options.pin) return;
      options.pin.dataset.state = value;
      options.pin.dataset.currentIndex = String(state.index);
    }

    function setTape(value) {
      if (!options.tape) return;
      options.tape.dataset.tapeState = value;
    }

    function applySelection() {
      const half = Math.floor(count / 2);
      options.slides.forEach((slide, index) => {
        slide.dataset.slot = String((index - state.index + count + half) % count - half);
        slide.setAttribute("aria-hidden", String(index !== state.index));
      });
      options.topics.forEach((topic, index) => {
        topic.hidden = index !== state.index;
        topic.setAttribute("aria-hidden", String(index !== state.index));
      });
      options.dots.forEach((dot, index) => {
        if (index === state.index) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
      options.position.textContent = `${pad(state.index + 1)} / ${pad(count)}`;
      options.root.dataset.index = String(state.index);
    }

    function emit(source, previous) {
      options.eventTarget.dispatchEvent(new window.CustomEvent("jiangcheng:carousel-change", {
        detail: { index: state.index, previous, source }
      }));
    }

    function commit(source) {
      const previous = state.index;
      state.index = state.candidate;
      state.candidate = null;
      state.switchElapsed = 0;
      options.status.textContent = `第 ${state.index + 1} 张，共 ${count} 张`;
      applySelection();
      options.root.dataset.transition = "switching";
      setPin("moving");
      setTape("attaching");
      if (reduced) finishSwitch();
      emit(source, previous);
      updateFrameRegistration();
    }

    function finishSwitch() {
      state.requestId += 1;
      state.candidate = null;
      state.phase = "holding";
      options.root.dataset.phase = "holding";
      options.root.dataset.transition = reduced ? "static" : "settled";
      setPin("current");
      setTape("attached");
    }

    function failCandidate(message) {
      state.failedIndex = state.candidate;
      finishSwitch();
      options.error.hidden = false;
      options.status.textContent = message;
      updateFrameRegistration();
    }

    function beginSwitch(index, source) {
      cancelHover();
      state.candidate = index;
      state.phase = "switching";
      state.switchElapsed = 0;
      const requestId = ++state.requestId;
      options.root.dataset.phase = "switching";
      options.root.dataset.transition = "preparing";
      setPin("preparing");
      setTape("lifting");
      Promise.resolve(options.prepare(state.candidate)).then(() => {
        if (disposed || requestId !== state.requestId) return;
        commit(source);
      }).catch(() => {
        if (disposed || requestId !== state.requestId) return;
        failCandidate("下一张图片暂时无法显示，已保留当前内容。");
      });
    }

    function advanceSwitch(delta) {
      state.switchElapsed += delta;
      if (state.candidate === null && state.switchElapsed >= SWITCH_MS) finishSwitch();
      if (state.candidate !== null && state.switchElapsed >= PREPARE_MS) failCandidate("下一张图片加载超时，已保留当前内容。");
    }

    function advanceHolding(delta) {
      if (!canAdvance()) return;
      state.elapsed += delta;
      if (state.elapsed >= HOLD_MS) request(state.index + 1, "auto");
      else applyProgress();
    }

    function onFrame(delta) {
      if (state.phase === "switching") advanceSwitch(delta);
      else advanceHolding(delta);
      updateFrameRegistration();
    }

    function updateFrameRegistration() {
      const shouldRun = !disposed && !options.document.hidden && (state.phase === "switching" || canAdvance());
      if (shouldRun && !frameHandle) frameHandle = motion.raf("carousel", onFrame);
      if (!shouldRun && frameHandle) {
        frameHandle.dispose();
        frameHandle = null;
      }
    }

    function request(index, source = "manual") {
      index = ((index % count) + count) % count;
      state.failedIndex = null;
      options.error.hidden = true;
      state.elapsed = 0;
      if (index !== state.index) beginSwitch(index, source);
      else if (state.candidate !== null) finishSwitch();
      applyProgress();
      updateFrameRegistration();
    }

    function setIntent(enabled) {
      state.intent = Boolean(enabled);
      if (reduced && state.intent) writeStored(options.storage, REDUCED_KEY, "yes");
      if (!reduced && state.intent) writeStored(options.storage, REDUCED_KEY, "no");
      writeStored(options.storage, INTENT_KEY, state.intent ? "on" : "off");
      state.elapsed = 0;
      applyToggle();
      applyProgress();
      updateFrameRegistration();
    }

    function addCause(cause) {
      causes.add(cause);
      if (cause === "hidden" || cause === "outOfView") {
        cancelHover();
        if (state.candidate !== null) failCandidate("下一张图片尚未就绪，已保留当前内容。");
        else if (state.phase === "switching") finishSwitch();
      }
      updateFrameRegistration();
    }

    function removeCause(cause) {
      causes.delete(cause);
      updateFrameRegistration();
    }

    function restoreIntent() {
      const stored = readStored(options.storage, INTENT_KEY);
      if (reduced) return readStored(options.storage, REDUCED_KEY) === "yes";
      if (stored === "on") return true;
      if (stored === "off") return false;
      return true;
    }

    function onReducedChange(value) {
      reduced = value;
      if (value) writeStored(options.storage, REDUCED_KEY, "no");
      state.intent = restoreIntent();
      state.elapsed = 0;
      if (state.candidate === null) finishSwitch();
      applyToggle();
      applyProgress();
      updateFrameRegistration();
    }

    function cancelHover() {
      clearTimeout(hoverTimer);
      hoveredIndex = -1;
    }

    function cardIndex(event) {
      return options.slides.indexOf(event.target.closest("[data-carousel-slide]"));
    }

    function bindControls() {
      options.previousButton.addEventListener("click", () => request(state.index - 1));
      options.nextButton.addEventListener("click", () => request(state.index + 1));
      options.toggleButton.addEventListener("click", () => {
        const nextIntent = !state.intent;
        setIntent(nextIntent);
        toggleFocusExempt = nextIntent;
        if (nextIntent) removeCause("focus");
        updateFrameRegistration();
      });
      options.retryButton.addEventListener("click", () => {
        if (state.failedIndex !== null) request(state.failedIndex, "retry");
      });
      options.dots.forEach((dot, index) => dot.addEventListener("click", () => request(index)));
      options.root.addEventListener("keydown", event => {
        const targets = { ArrowLeft: state.index - 1, ArrowRight: state.index + 1, Home: 0, End: count - 1 };
        if (!Object.hasOwn(targets, event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        request(targets[event.key]);
      });
      options.root.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") addCause("hover");
      });
      options.root.addEventListener("pointerleave", () => removeCause("hover"));
      options.stage.addEventListener("pointermove", event => {
        if (event.pointerType !== "mouse" || state.phase !== "holding") return;
        const index = cardIndex(event);
        if (index === hoveredIndex) return;
        cancelHover();
        if (index === -1 || index === state.index || index === state.failedIndex) return;
        hoveredIndex = index;
        hoverTimer = setTimeout(() => request(index), HOVER_MS);
      });
      options.stage.addEventListener("pointerleave", cancelHover);
      options.stage.addEventListener("click", event => {
        if (skipCardClick) return;
        const index = cardIndex(event);
        if (index !== -1 && index !== state.index) request(index);
      });
      options.root.addEventListener("focusin", event => {
        cancelHover();
        if (event.target === options.toggleButton && toggleFocusExempt) return;
        toggleFocusExempt = false;
        addCause("focus");
      });
      options.root.addEventListener("focusout", event => {
        if (options.root.contains(event.relatedTarget)) {
          if (toggleFocusExempt) {
            toggleFocusExempt = false;
            addCause("focus");
          }
          return;
        }
        toggleFocusExempt = false;
        removeCause("focus");
      });
      options.root.addEventListener("pointerdown", event => {
        cancelHover();
        skipCardClick = false;
        if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
        gesture = { x: event.clientX, y: event.clientY, id: event.pointerId };
        addCause("touch");
      });
      options.root.addEventListener("pointerup", event => {
        if (!gesture || gesture.id !== event.pointerId) return;
        const horizontal = event.clientX - gesture.x;
        const vertical = event.clientY - gesture.y;
        const threshold = Math.max(50, (options.root.clientWidth || 0) * 0.12);
        gesture = null;
        removeCause("touch");
        if (Math.abs(horizontal) >= threshold && Math.abs(horizontal) > Math.abs(vertical)) {
          skipCardClick = true;
          request(state.index + (horizontal < 0 ? 1 : -1));
        }
      });
      options.root.addEventListener("pointercancel", () => {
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
    finishSwitch();
    applyToggle();
    applyProgress();
    bindControls();
    updateFrameRegistration();
    const stopVisibility = motion.observeVisibility(options.root, visible => {
      if (visible) removeCause("outOfView");
      else addCause("outOfView");
    });
    const stopReduced = motion.onReduced(onReducedChange);

    return {
      request,
      setIntent,
      addCause,
      removeCause,
      getState: () => ({
        index: state.index,
        candidate: state.candidate,
        phase: state.phase,
        intent: state.intent,
        failedIndex: state.failedIndex,
        causes: [...causes]
      }),
      dispose() {
        disposed = true;
        cancelHover();
        stopVisibility();
        stopReduced();
        frameHandle?.dispose();
        frameHandle = null;
      }
    };
  }

  window.JiangchengCarousel = { create };

  if (typeof document === "undefined") return;
  const root = document.querySelector("[data-carousel]");
  if (!root || !window.JiangchengMotion) return;
  document.documentElement.classList.remove("no-js");

  const slides = [...root.querySelectorAll("[data-carousel-slide]")];
  const topics = [...document.querySelectorAll("[data-carousel-topic]")];
  const dots = [...root.querySelectorAll("[data-carousel-dot]")];

  function prepare(index) {
    const image = slides[index]?.querySelector("img");
    if (!image) return Promise.resolve(index);
    if (image.loading === "lazy") image.loading = "eager";
    return image.decode();
  }

  window.JiangchengCarousel.instance = create({
    root,
    stage: root.querySelector(".carousel-stage"),
    slides,
    topics,
    dots,
    pin: root.querySelector("[data-carousel-pin]"),
    tape: root.querySelector("[data-carousel-tape]"),
    previousButton: root.querySelector("[data-carousel-previous]"),
    nextButton: root.querySelector("[data-carousel-next]"),
    toggleButton: root.querySelector("[data-carousel-toggle]"),
    position: root.querySelector("[data-carousel-position]"),
    progress: root.querySelector("[data-carousel-progress]"),
    status: root.querySelector("[data-carousel-status]"),
    error: root.querySelector("[data-carousel-error]"),
    retryButton: root.querySelector("[data-carousel-retry]"),
    motion: window.JiangchengMotion,
    storage: window.sessionStorage,
    document,
    eventTarget: window,
    prepare
  });
})();
