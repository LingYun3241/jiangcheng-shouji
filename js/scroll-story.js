"use strict";

(() => {
  function clamp(value) {
    return Math.min(1, Math.max(0, value));
  }

  function computeScrollState(progress, viewportHeight) {
    const value = clamp(progress);
    return {
      progress: value,
      cameraY: value * viewportHeight * 0.12,
      cameraScale: 1 - value * 0.14,
      parallaxFar: value * viewportHeight * 0.03,
      parallaxNear: value * viewportHeight * 0.09
    };
  }

  function computeMagnetOffset(pointerX, pointerY, centerX, centerY, width, height) {
    const range = 120;
    const distanceX = pointerX - centerX;
    const distanceY = pointerY - centerY;
    if (Math.abs(distanceX) > range || Math.abs(distanceY) > range) return { x: 0, y: 0 };
    const length = Math.hypot(distanceX, distanceY) || 1;
    if (length <= 2) return { x: 0, y: 0 };
    const strength = Math.min(6, length / 5, 6 / Math.max(Math.abs(distanceX), Math.abs(distanceY)) * length);
    const truncate = value => Math.trunc(value * 1000) / 1000;
    return {
      x: truncate((distanceX / length) * strength),
      y: truncate((distanceY / length) * strength)
    };
  }

  function computePointerParallax(pointerX, pointerY, width, height, limit) {
    if (!width || !height) return { x: 0, y: 0 };
    const normalizedX = Math.max(-1, Math.min(1, (pointerX / width) * 2 - 1));
    const normalizedY = Math.max(-1, Math.min(1, (pointerY / height) * 2 - 1));
    const x = normalizedX * limit;
    const y = normalizedY * limit;
    const length = Math.hypot(x, y);
    const scale = length > limit ? limit / length : 1;
    return { x: Number((x * scale).toFixed(3)), y: Number((y * scale).toFixed(3)) };
  }

  function pointerEffectsEnabled({ pointerType, reduced, keyboard }) {
    return pointerType === "mouse" && !reduced && !keyboard;
  }

  function bindTicketCards(cards) {
    cards.forEach(card => {
      card.dataset.ticketState = "idle";
      card.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") card.dataset.ticketState = "hover";
      });
      card.addEventListener("pointerleave", event => {
        if (event.pointerType === "mouse") card.dataset.ticketState = card.matches?.(":focus-within") ? "focus" : "idle";
      });
      card.addEventListener("focusin", () => {
        card.dataset.ticketState = "focus";
      });
      card.addEventListener("focusout", () => {
        card.dataset.ticketState = "idle";
      });
    });
    return cards;
  }

  function formatFactCount(value, unit) {
    return `${value} ${unit}`;
  }

  function stampDuration() {
    return 900;
  }

  function stampDelay(index) {
    return index * 120;
  }

  function stampScale(progress) {
    const fallProgress = clamp(progress / 0.2);
    return 1.6 - fallProgress * 0.6;
  }

  function stampInk(progress) {
    return clamp((progress - 0.2) / (60 / stampDuration()));
  }

  function stampRotation(progress) {
    return -6 * stampInk(progress);
  }

  function initialize() {
    const root = document.querySelector("[data-scroll-story]");
    const scene = window.JiangchengScene?.instance;
    const motion = window.JiangchengMotion;
    if (!root || !scene || !motion) return;
    const chapters = [...root.querySelectorAll("[data-scroll-chapter]")];
    const stamps = [...root.querySelectorAll(".chapter-stamp")];
    const facts = [...root.querySelectorAll("[data-fact-count]")];
    const magnets = [...document.querySelectorAll(".hero-actions .button, .ticket-card a")];
    const ticketCards = [...root.querySelectorAll("[data-ticket-card]")];
    const hero = document.querySelector("[data-pointer-parallax]");
    const inkCursor = document.querySelector("[data-ink-cursor]");
    const immediate = motion.reduced() || typeof window.IntersectionObserver !== "function";
    const tasks = [];
    let pending = false;
    let keyboardActive = false;
    let lastPointer = null;

    function completeContent() {
      facts.forEach(fact => {
        fact.textContent = formatFactCount(Number(fact.dataset.factCount), fact.dataset.factUnit || "");
      });
      chapters.forEach(chapter => chapter.classList.add("is-entered"));
      stamps.forEach(stamp => {
        stamp.classList.add("is-stamped");
        stamp.dataset.ink = "settled";
      });
    }

    function stopTasks() {
      tasks.splice(0).forEach(task => task.dispose());
    }

    bindTicketCards(ticketCards);

    if (immediate) {
      completeContent();
    } else {
      facts.forEach((fact, index) => {
        motion.observeOnce(fact, () => {
          const target = Number(fact.dataset.factCount);
          const unit = fact.dataset.factUnit || "";
          const started = performance.now();
          const task = motion.raf(`fact-${index}`, () => {
            const progress = clamp((performance.now() - started) / 600);
            fact.textContent = formatFactCount(Math.round(target * progress), unit);
            if (progress < 1) return;
            fact.textContent = formatFactCount(target, unit);
            task.dispose();
          });
          tasks.push(task);
        });
      });
    }

    function apply(userInput) {
      pending = false;
      const range = Math.max(1, root.offsetHeight - window.innerHeight);
      const progress = clamp((window.scrollY - root.offsetTop) / range);
      const state = computeScrollState(progress, window.innerHeight);
      root.dataset.progress = state.progress.toFixed(4);
      root.style?.setProperty("--story-progress", state.progress.toFixed(4));
      root.style?.setProperty("--story-camera-y", `${state.cameraY}px`);
      root.style?.setProperty("--story-camera-scale", String(state.cameraScale));
      root.style?.setProperty("--story-parallax-far", `${state.parallaxFar}px`);
      root.style?.setProperty("--story-parallax-near", `${state.parallaxNear}px`);
      const atlas = hero?.getBoundingClientRect?.();
      const heroProgress = atlas ? clamp((window.innerHeight - atlas.top) / Math.max(1, window.innerHeight + atlas.height)) : state.progress;
      scene.setScrollProgress(Math.max(state.progress, .72 * heroProgress), userInput, heroProgress);
    }

    function requestApply(userInput) {
      if (pending || motion.reduced()) return;
      pending = true;
      window.requestAnimationFrame(() => apply(userInput));
    }

    window.addEventListener("scroll", () => requestApply(true), { passive: true });
    window.addEventListener("resize", () => requestApply(false));
    if (!immediate) {
      chapters.forEach(chapter => {
        motion.observeOnce(chapter, () => chapter.classList.add("is-entered"));
      });
      stamps.forEach((stamp, index) => {
        motion.observeOnce(stamp, () => {
          const started = performance.now() + stampDelay(index);
          stamp.dataset.ink = "pending";
          stamp.style.filter = "url(#stamp-ink-filter)";
          const task = motion.raf(`stamp-${index}`, () => {
            const elapsed = performance.now() - started;
            if (elapsed < 0) return;
            const progress = clamp(elapsed / stampDuration());
            stamp.style.setProperty("--stamp-scale", stampScale(progress).toFixed(3));
            stamp.style.setProperty("--stamp-ink", stampInk(progress).toFixed(3));
            stamp.style.setProperty("--stamp-rotation", `${stampRotation(progress).toFixed(2)}deg`);
            stamp.dataset.ink = progress < 1 ? "active" : "settled";
            if (progress < 1) return;
            stamp.classList.add("is-stamped");
            stamp.style.removeProperty("filter");
            task.dispose();
          });
          tasks.push(task);
        });
      });
    }

    function resetPointerEffects() {
      magnets.forEach(element => {
        element.style.setProperty("--magnet-x", "0px");
        element.style.setProperty("--magnet-y", "0px");
        element.dataset.magnetState = "idle";
      });
      hero?.style.setProperty("--pointer-parallax-x", "0px");
      hero?.style.setProperty("--pointer-parallax-y", "0px");
      if (hero) hero.dataset.pointerState = "idle";
      if (inkCursor) inkCursor.dataset.state = "idle";
    }

    function applyPointer(event) {
      const enabled = pointerEffectsEnabled({
        pointerType: event.pointerType,
        reduced: motion.reduced(),
        keyboard: keyboardActive
      });
      if (!enabled) {
        resetPointerEffects();
        return;
      }
      magnets.forEach(element => {
        const rect = element.getBoundingClientRect();
        const offset = computeMagnetOffset(
          event.clientX,
          event.clientY,
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
          rect.width,
          rect.height
        );
        element.style.setProperty("--magnet-x", `${offset.x}px`);
        element.style.setProperty("--magnet-y", `${offset.y}px`);
        element.dataset.magnetState = offset.x || offset.y ? "active" : "idle";
      });
      if (hero) {
        const rect = hero.getBoundingClientRect();
        const offset = computePointerParallax(
          event.clientX - rect.left,
          event.clientY - rect.top,
          rect.width,
          rect.height,
          12
        );
        hero.style.setProperty("--pointer-parallax-x", `${offset.x}px`);
        hero.style.setProperty("--pointer-parallax-y", `${offset.y}px`);
        hero.dataset.pointerState = "active";
      }
      if (inkCursor) {
        inkCursor.dataset.state = "active";
        inkCursor.style.setProperty("--ink-cursor-x", `${event.clientX}px`);
        inkCursor.style.setProperty("--ink-cursor-y", `${event.clientY}px`);
      }
      if (lastPointer) {
        const distance = Math.hypot(event.clientX - lastPointer.x, event.clientY - lastPointer.y);
        if (distance > 2) {
          scene.addRippleImpulse?.(
            event.clientX - lastPointer.x,
            event.clientY - lastPointer.y,
            Math.min(1, distance / 40)
          );
        }
      }
      lastPointer = { x: event.clientX, y: event.clientY };
    }

    document.addEventListener("pointermove", applyPointer);
    document.addEventListener("pointerleave", () => {
      lastPointer = null;
      resetPointerEffects();
    });
    document.addEventListener("keydown", () => {
      keyboardActive = true;
      resetPointerEffects();
    });
    document.addEventListener("pointerdown", event => {
      keyboardActive = false;
      if (event.pointerType !== "mouse") resetPointerEffects();
    });
    motion.onReduced(reduced => {
      scene.setReduced(reduced);
      if (!reduced) {
        requestApply(false);
        return;
      }
      stopTasks();
      completeContent();
      resetPointerEffects();
      root.dataset.progress = "0";
      root.style?.setProperty("--story-progress", "0");
      root.style?.setProperty("--story-camera-y", "0px");
      root.style?.setProperty("--story-camera-scale", "1");
      root.style?.setProperty("--story-parallax-far", "0px");
      root.style?.setProperty("--story-parallax-near", "0px");
    });
    apply(false);
  }

  window.JiangchengScroll = {
    computeScrollState,
    computeMagnetOffset,
    computePointerParallax,
    pointerEffectsEnabled,
    bindTicketCards,
    formatFactCount,
    stampDuration,
    stampDelay,
    stampScale,
    stampInk,
    stampRotation,
    initialize
  };

  if (typeof document !== "undefined") initialize();
})();
