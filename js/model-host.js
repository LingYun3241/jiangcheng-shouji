"use strict";

(() => {
  function createPerformanceMonitor() {
    let slowFrames = 0;
    let level = 0;
    return {
      record(delta) {
        slowFrames = delta > 1000 / 45 ? slowFrames + 1 : 0;
        if (slowFrames >= 30 && level < 4) {
          level += 1;
          slowFrames = 0;
        }
        return level;
      },
      getLevel: () => level
    };
  }

  function createHost(options) {
    const motion = window.JiangchengMotion;
    const { canvas, renderer, root } = options;
    const state = { status: "idle", frames: 0, draws: 0, level: 0, running: false };
    const monitor = createPerformanceMonitor();
    let context = null;
    let frame = null;
    let visible = !root;
    let suspended = false;
    let firstDelta = true;
    const cleanups = [];

    function setStatus(status) {
      state.status = status;
      if (root?.dataset) root.dataset.webgl = status;
    }

    function listen(target, type, handler) {
      if (!target?.addEventListener) return;
      target.addEventListener(type, handler);
      cleanups.push(() => target.removeEventListener(type, handler));
    }

    function available() {
      return visible && !suspended && !document.hidden;
    }

    function setRunning(running) {
      if (running === state.running) return;
      state.running = running;
      if (!running) {
        frame?.pause();
        renderer.pause?.();
        return;
      }
      firstDelta = true;
      renderer.resume?.();
      if (frame) frame.resume();
      else frame = motion.raf(`model-${options.id}`, renderFrame);
    }

    function render(delta) {
      try {
        const dpr = Math.min(window.devicePixelRatio || 1, [2, 2, 1.5, 1, 1][state.level]);
        renderer.render({
          ...state, delta, dpr, reduced: motion.reduced() || state.level === 4
        });
        state.draws += 1;
      } catch (error) {
        fail(error);
      }
    }

    function renderFrame(delta) {
      if (firstDelta) delta = 0;
      firstDelta = false;
      state.frames += 1;
      const previous = state.level;
      state.level = monitor.record(delta);
      if (previous !== state.level && root?.dataset) root.dataset.webglLevel = String(state.level);
      render(delta);
      if (state.level === 4) setRunning(false);
    }

    function fail(error) {
      setRunning(false);
      renderer.dispose();
      setStatus("unsupported");
      console.warn("江城手记 3D 已切换到静态替代", error);
    }

    function initialize(restoring = false) {
      try {
        context ||= canvas.getContext("webgl2", { alpha: true, antialias: true });
        if (!context) {
          setStatus("unsupported");
          return;
        }
        if (restoring && renderer.restore) renderer.restore(context);
        else renderer.init(context);
        setStatus("ready");
      } catch (error) {
        fail(error);
      }
    }

    function reconcile(force = false) {
      if (available() && state.status === "pending") initialize();
      if (!available() || state.status !== "ready") {
        setRunning(false);
        return;
      }
      if (force || state.draws === 0) render(0);
      if (state.status === "ready") {
        setRunning(options.animated !== false && !motion.reduced() && state.level < 4);
      }
    }

    function onLost(event) {
      event.preventDefault();
      setRunning(false);
      renderer.lost?.();
      setStatus("lost");
    }

    function onRestored() {
      if (state.status !== "lost") return;
      initialize(true);
      reconcile(true);
    }

    function onResize() {
      if (!state.running) reconcile(true);
    }

    let dprQuery;
    function watchDpr() {
      dprQuery?.removeEventListener("change", onDprChange);
      dprQuery = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      dprQuery?.addEventListener("change", onDprChange, { once: true });
    }

    function onDprChange() {
      watchDpr();
      onResize();
    }

    function mount() {
      if (state.status !== "idle") return state;
      setStatus("pending");
      listen(canvas, "webglcontextlost", onLost);
      listen(canvas, "webglcontextrestored", onRestored);
      listen(document, "visibilitychange", () => reconcile(true));
      listen(window, "pagehide", event => {
        if (!event.persisted) dispose();
        else {
          suspended = true;
          reconcile();
        }
      });
      listen(window, "pageshow", () => {
        suspended = false;
        reconcile(true);
      });
      listen(window, "resize", onResize);
      const stopReduced = motion.onReduced?.(() => reconcile(true));
      if (stopReduced) cleanups.push(stopReduced);
      if (root && motion.observeVisibility) {
        cleanups.push(motion.observeVisibility(root, value => {
          visible = value;
          reconcile(true);
        }));
      }
      if (root && window.ResizeObserver) {
        const observer = new window.ResizeObserver(onResize);
        observer.observe(root);
        cleanups.push(() => observer.disconnect());
      }
      watchDpr();
      cleanups.push(() => dprQuery?.removeEventListener("change", onDprChange));
      reconcile();
      return state;
    }

    function dispose() {
      if (state.status === "disposed") return;
      setRunning(false);
      frame?.dispose();
      for (const cleanup of cleanups.splice(0)) cleanup();
      renderer.dispose();
      if (context && !context.isContextLost?.()) context.getExtension?.("WEBGL_lose_context")?.loseContext();
      context = null;
      setStatus("disposed");
      options.onDispose?.();
    }

    return {
      canvas,
      mount,
      invalidate() { if (!state.running) reconcile(true); },
      dispose,
      getState: () => ({ ...state })
    };
  }

  function createProxy(options) {
    const listeners = {
      pointerdown(event) {
        emit("pointerdown", { x: event.clientX, y: event.clientY, pointerType: event.pointerType });
      },
      keydown(event) {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        emit("keydown", { key: event.key });
      }
    };
    let active = false;

    function emit(type, detail) {
      options.eventTarget.dispatchEvent(new window.CustomEvent("jiangcheng:model-input", {
        detail: { id: options.id, type, ...detail }
      }));
    }

    function activate() {
      if (active) return;
      active = true;
      options.slot.hidden = false;
      options.slot.setAttribute("role", "group");
      options.slot.setAttribute("tabindex", "0");
      options.slot.addEventListener("pointerdown", listeners.pointerdown);
      options.slot.addEventListener("keydown", listeners.keydown);
    }

    function deactivate() {
      if (!active) return;
      active = false;
      options.slot.hidden = true;
      options.slot.removeAttribute("role");
      options.slot.removeAttribute("tabindex");
      options.slot.removeEventListener("pointerdown", listeners.pointerdown);
      options.slot.removeEventListener("keydown", listeners.keydown);
    }

    return {
      get active() { return active; },
      activate,
      deactivate
    };
  }

  window.JiangchengModelHost = { createHost, createProxy, createPerformanceMonitor };
})();
