"use strict";

(() => {
  const tasks = new Map();
  const reducedSubscribers = new Set();
  const reducedQuery = typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false, addEventListener() {}, removeEventListener() {} };
  let frameId = 0;
  let lastTime = null;
  let pageSuspended = false;

  function runningTasks() {
    return [...tasks.values()].filter(task => task.running);
  }

  function cancelFrame() {
    if (frameId) window.cancelAnimationFrame(frameId);
    frameId = 0;
    lastTime = null;
  }

  function schedule() {
    if (frameId || document.hidden || pageSuspended || runningTasks().length === 0) return;
    frameId = window.requestAnimationFrame(runFrame);
  }

  function runFrame(now) {
    frameId = 0;
    const delta = lastTime === null ? 0 : Math.max(0, now - lastTime);
    lastTime = now;
    for (const task of [...tasks.values()]) {
      if (task.running) task.callback(delta, now);
    }
    if (runningTasks().length === 0 || document.hidden || pageSuspended) {
      lastTime = null;
      return;
    }
    schedule();
  }

  function raf(owner, callback) {
    const previous = tasks.get(owner);
    if (previous) previous.handle.dispose();
    const task = { owner, callback, running: true, handle: null };
    task.handle = {
      pause() {
        task.running = false;
        if (runningTasks().length === 0) cancelFrame();
      },
      resume() {
        task.running = true;
        lastTime = null;
        schedule();
      },
      dispose() {
        tasks.delete(owner);
        if (runningTasks().length === 0) cancelFrame();
      }
    };
    tasks.set(owner, task);
    schedule();
    return task.handle;
  }

  function createObserver(element, callback, options) {
    const Observer = window.IntersectionObserver;
    if (!Observer || !element) return null;
    const observer = new Observer(callback, options);
    observer.observe(element);
    return () => observer.disconnect();
  }

  function observeOnce(element, onEnter) {
    if (!window.IntersectionObserver || !element) {
      onEnter(element);
      return () => {};
    }
    let finished = false;
    let cleanup = () => {};
    cleanup = createObserver(element, entries => {
      if (finished || !entries.some(entry => entry.isIntersecting)) return;
      finished = true;
      cleanup();
      onEnter(element);
    }, { threshold: 0.15 });
    return cleanup;
  }

  function observeVisibility(element, onChange) {
    const cleanup = createObserver(element, entries => {
      const entry = entries[entries.length - 1];
      if (entry) onChange(entry.isIntersecting, entry);
    }, { threshold: [0, 0.15] });
    if (cleanup) return cleanup;
    onChange(true, null);
    return () => {};
  }

  function spring(options = {}) {
    const stiffness = options.stiffness ?? 170;
    const damping = options.damping ?? 22;
    const mass = options.mass ?? 1;
    let target = 0;
    return {
      setTarget(value) {
        target = value;
      },
      getTarget: () => target,
      step(deltaMs, value, velocity = 0) {
        const seconds = Math.min(deltaMs / 1000, 0.034);
        const acceleration = (-stiffness * (value - target) - damping * velocity) / mass;
        const nextVelocity = velocity + acceleration * seconds;
        return value + nextVelocity * seconds;
      }
    };
  }

  function reduced() {
    return reducedQuery.matches;
  }

  function onReduced(listener) {
    reducedSubscribers.add(listener);
    return () => reducedSubscribers.delete(listener);
  }

  function notifyReduced() {
    for (const listener of [...reducedSubscribers]) listener(reduced());
  }

  if (typeof reducedQuery.addEventListener === "function") {
    reducedQuery.addEventListener("change", notifyReduced);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelFrame();
    else schedule();
  });
  window.addEventListener("pagehide", () => {
    pageSuspended = true;
    cancelFrame();
  });
  window.addEventListener("pageshow", () => {
    pageSuspended = false;
    schedule();
  });

  window.JiangchengMotion = {
    raf,
    observeOnce,
    observeVisibility,
    spring,
    reduced,
    onReduced,
    getActiveTaskCount: () => tasks.size
  };
})();
