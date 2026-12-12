"use strict";

(() => {
  const PRESETS = [
    {
      index: 0,
      topic: "tower",
      tod: "day",
      camera: { x: 0, y: 0, scale: 1 },
      ripple: { x: 58, y: 44 },
      boat: { x: 54, y: 50 }
    },
    {
      index: 1,
      topic: "bridge",
      tod: "dusk",
      camera: { x: -18, y: 8, scale: 1.04 },
      ripple: { x: 48, y: 58 },
      boat: { x: 44, y: 61 }
    },
    {
      index: 2,
      topic: "lake",
      tod: "day",
      camera: { x: 16, y: 12, scale: 1.08 },
      ripple: { x: 70, y: 36 },
      boat: { x: 66, y: 40 }
    },
    {
      index: 3,
      topic: "bund",
      tod: "dusk",
      camera: { x: 10, y: -6, scale: 1.03 },
      ripple: { x: 36, y: 40 },
      boat: { x: 33, y: 43 }
    },
    {
      index: 4,
      topic: "food",
      tod: "dawn",
      camera: { x: -12, y: -10, scale: 1.06 },
      ripple: { x: 64, y: 66 },
      boat: { x: 60, y: 69 }
    }
  ];
  const SCROLL_WINDOW_MS = 1500;
  const BOAT_SPRING = 18;
  const BOAT_DAMPING = 7;
  const BOAT_MAX_SPEED = 24;

  function clamp(value) {
    return Math.min(1, Math.max(0, value));
  }

  function computeBoatPath(progress, anchor) {
    const value = clamp(progress);
    const arc = Math.sin(value * Math.PI);
    return {
      x: Number((anchor.x + arc * 8 + value * 4).toFixed(3)),
      y: Number((anchor.y - arc * 5 + value * 6).toFixed(3)),
      rotation: Number((Math.sin(value * Math.PI * 2) * 4).toFixed(3))
    };
  }

  function createBoatMotion() {
    return { x: 0, y: 0, vx: 0, vy: 0 };
  }

  function applyRippleImpulse(motion, directionX, directionY, strength = 1) {
    const length = Math.hypot(directionX, directionY) || 1;
    const impulse = Math.min(1, Math.max(0, strength)) * BOAT_MAX_SPEED;
    motion.vx = Math.max(-BOAT_MAX_SPEED, Math.min(BOAT_MAX_SPEED, motion.vx + (directionX / length) * impulse));
    motion.vy = Math.max(-BOAT_MAX_SPEED, Math.min(BOAT_MAX_SPEED, motion.vy + (directionY / length) * impulse));
    return motion;
  }

  function stepBoatMotion(motion, deltaMs) {
    const delta = Math.min(0.05, Math.max(0, deltaMs / 1000));
    motion.vx += (-BOAT_SPRING * motion.x - BOAT_DAMPING * motion.vx) * delta;
    motion.vy += (-BOAT_SPRING * motion.y - BOAT_DAMPING * motion.vy) * delta;
    motion.x += motion.vx * delta;
    motion.y += motion.vy * delta;
    const settled = Math.hypot(motion.x, motion.y) < 0.001 && Math.hypot(motion.vx, motion.vy) < 0.001;
    if (settled) Object.assign(motion, createBoatMotion());
    return motion;
  }

  function getContract() {
    return {
      fallback: {
        renderer: "2d",
        complete: true,
        layers: ["scene-map", "scene-light", "scene-ripple", "scene-boat"],
        events: ["jiangcheng:carousel-change", "jiangcheng:time-change", "jiangcheng:scene-state"]
      },
      webgl: {
        status: "implemented",
        mount: "[data-model-slot=\"river\"]",
        preserve: "[data-river-scene]",
        renderer: { render: "render(snapshot)", dispose: "dispose()" },
        lifecycle: ["init", "render", "pause", "resume", "dispose"],
        fallback: { renderer: "2d" },
        snapshotFields: ["index", "source", "tod", "cameraOwner", "camera", "ripple", "boat", "rippleActive", "scrollProgress", "renderer"]
      }
    };
  }

  function clonePreset(preset) {
    return {
      ...preset,
      camera: { ...preset.camera },
      ripple: { ...preset.ripple },
      boat: { ...preset.boat }
    };
  }

  function create(options) {
    const root = options.root;
    const eventTarget = options.eventTarget;
    const now = options.now || (() => Date.now());
    const time = options.time || null;
    let reduced = options.reduced ? options.reduced() : false;
    let renderer = null;
    let lastScrollAt = -Infinity;
    let viewPreset = PRESETS[0];
    const boatMotion = createBoatMotion();
    let boatFrame = null;
    const state = {
      index: 0,
      source: "initial",
      tod: time?.getActual() || PRESETS[0].tod,
      cameraOwner: "static",
      camera: clonePreset(PRESETS[0]).camera,
      ripple: clonePreset(PRESETS[0]).ripple,
      boat: clonePreset(PRESETS[0]).boat,
      boatAnchor: clonePreset(PRESETS[0]).boat,
      rippleActive: false,
      scrollProgress: 0,
      cameraProgress: 0,
      renderer: "2d"
    };

    function cameraFor(progress) {
      const preset = viewPreset;
      return {
        x: preset.camera.x * (1 - progress),
        y: preset.camera.y * (1 - progress) + progress * 24,
        scale: preset.camera.scale * (1 - progress) + progress * 0.86
      };
    }

    function applyRoot() {
      root.dataset.index = String(state.index);
      root.dataset.tod = state.tod;
      root.dataset.cameraOwner = state.cameraOwner;
      root.dataset.ripple = state.rippleActive ? "active" : "idle";
      root.style?.setProperty("--scene-camera-x", `${state.camera.x}px`);
      root.style?.setProperty("--scene-camera-y", `${state.camera.y}px`);
      root.style?.setProperty("--scene-camera-scale", String(state.camera.scale));
      root.style?.setProperty("--scene-ripple-x", `${state.ripple.x}%`);
      root.style?.setProperty("--scene-ripple-y", `${state.ripple.y}%`);
      root.style?.setProperty("--scene-boat-x", `${state.boat.x}%`);
      root.style?.setProperty("--scene-boat-y", `${state.boat.y}%`);
      root.style?.setProperty("--scene-boat-rotation", `${state.boat.rotation || 0}deg`);
      root.style?.setProperty("--scene-boat-offset-x", `${boatMotion.x.toFixed(3)}px`);
      root.style?.setProperty("--scene-boat-offset-y", `${boatMotion.y.toFixed(3)}px`);
    }

    function boatAt(progress) {
      if (reduced) return { ...state.boatAnchor };
      return computeBoatPath(progress, state.boatAnchor);
    }

    function runBoatFrame(delta) {
      stepBoatMotion(boatMotion, delta);
      state.boat = boatAt(state.scrollProgress);
      if (Math.hypot(boatMotion.x, boatMotion.y) === 0 && Math.hypot(boatMotion.vx, boatMotion.vy) === 0) {
        state.rippleActive = false;
        boatFrame?.dispose?.();
        boatFrame = null;
      }
      publish();
    }

    function startBoatFrame() {
      if (boatFrame || reduced) return;
      boatFrame = options.motion?.raf("scene-boat", runBoatFrame);
    }

    function publish() {
      applyRoot();
      const snapshot = getState();
      renderer?.render(snapshot);
      eventTarget.dispatchEvent(new window.CustomEvent("jiangcheng:scene-state", { detail: snapshot }));
    }

    function applyCarousel(detail) {
      const preset = PRESETS[detail.index] || PRESETS[0];
      const manualTime = time && (time.getMode() !== "auto" || time.getOverride?.());
      state.index = preset.index;
      state.source = detail.source || "manual";
      state.tod = manualTime ? time.getActual() : preset.tod;
      state.ripple = { ...preset.ripple };
      state.rippleActive = !reduced;

      if (reduced) {
        state.cameraOwner = "static";
      } else {
        const scrollOwnsCamera = now() - lastScrollAt < SCROLL_WINDOW_MS;
        if (state.source !== "auto") {
          state.boatAnchor = { ...preset.boat };
          state.boat = boatAt(state.scrollProgress);
          if (!scrollOwnsCamera) {
            viewPreset = preset;
            state.camera = { ...viewPreset.camera };
            state.cameraProgress = 0;
          }
        }
        state.cameraOwner = scrollOwnsCamera ? "scroll" : state.source === "auto" ? "carousel-static" : "carousel";
      }
      publish();
    }

    function applyTime(detail) {
      state.tod = detail?.mode === "auto" && !time?.getOverride?.()
        ? PRESETS[state.index].tod
        : detail?.actual || time?.getActual() || state.tod;
      publish();
    }

    function setScrollProgress(progress, userInput = true, cameraProgress = progress) {
      state.scrollProgress = clamp(progress);
      if (userInput) lastScrollAt = now();
      if (!reduced) {
        state.cameraProgress = clamp(cameraProgress);
        state.cameraOwner = "scroll";
        state.camera = cameraFor(state.cameraProgress);
        state.boat = boatAt(state.scrollProgress);
      }
      publish();
    }

    function setReduced(value) {
      reduced = Boolean(value);
      state.rippleActive = false;
      if (reduced) {
        state.cameraOwner = "static";
        state.cameraProgress = 0;
        state.camera = { ...PRESETS[0].camera };
        Object.assign(boatMotion, createBoatMotion());
        boatFrame?.dispose?.();
        boatFrame = null;
        state.boat = boatAt(state.scrollProgress);
      }
      publish();
    }

    function getState() {
      return {
        ...state,
        camera: { ...state.camera },
        ripple: { ...state.ripple },
        boat: { ...state.boat },
        boatAnchor: { ...state.boatAnchor },
        renderer: renderer ? "external" : "2d"
      };
    }

    eventTarget.addEventListener("jiangcheng:carousel-change", event => applyCarousel(event.detail));
    eventTarget.addEventListener("jiangcheng:time-change", event => applyTime(event.detail));
    publish();

    return {
      getPresets: () => PRESETS.map(clonePreset),
      getState,
      setScrollProgress,
      setReduced,
      addRippleImpulse(directionX, directionY, strength = 1) {
        if (reduced || root.querySelector?.('[data-model-slot="river"]')?.dataset.webgl === "ready") return false;
        applyRippleImpulse(boatMotion, directionX, directionY, strength);
        state.rippleActive = true;
        startBoatFrame();
        publish();
        return true;
      },
      registerRenderer(nextRenderer) {
        renderer?.dispose?.();
        renderer = nextRenderer;
        renderer.render(getState());
      },
      dispose() {
        boatFrame?.dispose?.();
        boatFrame = null;
        renderer?.dispose?.();
        renderer = null;
      }
    };
  }

  window.JiangchengScene = {
    create,
    PRESETS,
    computeBoatPath,
    createBoatMotion,
    applyRippleImpulse,
    stepBoatMotion,
    getContract
  };

  if (typeof document === "undefined") return;
  const root = document.querySelector("[data-river-scene]");
  if (!root) return;

  window.JiangchengScene.instance = create({
    root,
    eventTarget: window,
    time: window.JiangchengTime,
    motion: window.JiangchengMotion,
    reduced: () => window.JiangchengMotion?.reduced() ?? false
  });
})();
