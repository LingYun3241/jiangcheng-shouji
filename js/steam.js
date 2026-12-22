"use strict";

(() => {
  function createParticles(count, width, height, random = Math.random) {
    return Array.from({ length: count }, () => ({
      x: random() * width,
      y: height * (0.35 + random() * 0.65),
      radius: 5 + random() * 13,
      life: 1800 + random() * 800,
      age: 0,
      drift: random() * Math.PI * 2,
      width,
      height
    }));
  }

  function respawn(particle, random) {
    particle.x = random() * particle.width;
    particle.y = particle.height * (0.35 + random() * 0.65);
    particle.age = 0;
  }

  function stepParticles(particles, delta, width, height, random = Math.random) {
    for (const particle of particles) {
      particle.age += delta;
      if (particle.age >= particle.life) respawn(particle, random);
      particle.y -= delta * 0.028;
      particle.x += Math.sin(particle.age / 420 + particle.drift) * delta * 0.012;
      particle.x = Math.min(width, Math.max(0, particle.x));
      particle.y = Math.min(height, Math.max(0, particle.y));
    }
  }

  function drawParticles(context, particles) {
    const width = particles[0]?.width ?? 0;
    const height = particles[0]?.height ?? 0;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#fffaf0";
    for (const particle of particles) {
      const progress = particle.age / particle.life;
      context.globalAlpha = Math.sin(progress * Math.PI) * 0.34;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function createSteam(canvas, host, motion, options = {}) {
    const context = canvas.getContext("2d");
    if (!context) return null;
    const details = options.details ?? host.querySelector("details");
    const state = {
      visible: typeof window.IntersectionObserver !== "function",
      open: options.open ?? details?.open ?? true,
      handle: null,
      particles: []
    };

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.round(bounds.width));
      const height = Math.max(1, Math.round(bounds.height));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(60, Math.max(40, Math.round(width * height / 5000)));
      state.particles = createParticles(count, width, height);
    }

    function stop() {
      state.handle?.pause();
    }

    function start() {
      if (motion.reduced() || !state.visible || !state.open) {
        stop();
        return;
      }
      if (!state.handle) state.handle = motion.raf(host.id + "-steam", delta => {
        stepParticles(state.particles, delta, state.particles[0].width, state.particles[0].height);
        drawParticles(context, state.particles);
      });
      state.handle.resume();
    }

    function setOpen(open) {
      state.open = open;
      start();
    }

    function setVisible(visible) {
      state.visible = visible;
      start();
    }

    resize();
    canvas.hidden = false;
    canvas.style.pointerEvents = "none";
    if (typeof window.ResizeObserver === "function") {
      new window.ResizeObserver(() => {
        resize();
        if (state.open && state.visible && !motion.reduced()) drawParticles(context, state.particles);
      }).observe(canvas);
    }
    motion.observeVisibility(host, setVisible);
    if (typeof window.IntersectionObserver !== "function") start();
    motion.onReduced(() => {
      if (motion.reduced()) {
        stop();
        context.clearRect(0, 0, canvas.width, canvas.height);
      } else {
        start();
      }
    });
    return { setOpen };
  }

  function mount(canvas, host, motion, options = {}) {
    if (!canvas || !host || !motion) return null;
    return createSteam(canvas, host, motion, options);
  }

  function createMist(canvas, host, motion) {
    return mount(canvas, host, motion, { open: true });
  }

  function initializeSteps(recipe) {
    const steps = recipe.querySelector(".recipe-steps");
    if (!steps) return;
    const buttons = [...steps.querySelectorAll("[data-step-source]")];
    const tip = recipe.querySelector(".recipe-tip");
    if (!tip || buttons.length === 0) return;
    steps.hidden = false;
    tip.hidden = false;
    tip.textContent = buttons[0].dataset.tip;
    for (const button of buttons) {
      button.addEventListener("click", () => {
        for (const candidate of buttons) {
          candidate.setAttribute("aria-pressed", String(candidate === button));
        }
        tip.textContent = button.dataset.tip;
      });
    }
  }

  function animateDisclosure(recipe, motion) {
    const details = recipe.querySelector("details");
    const content = recipe.querySelector(".recipe-content");
    if (!details || !content) return;
    const summary = details.querySelector("summary");
    function finish(open) {
      details.open = open;
      content.style.height = "";
      content.style.overflow = "";
      recipe.dataset.open = String(open);
    }
    let animation;
    recipe.dataset.open = String(details.open);
    summary?.addEventListener("click", event => {
      if (motion.reduced() || typeof content.animate !== "function") return;
      event.preventDefault();
      if (animation) return;
      const expanding = !details.open;
      if (expanding) details.open = true;
      const height = content.scrollHeight;
      const from = expanding ? 0 : height;
      const to = expanding ? height : 0;
      content.style.overflow = "hidden";
      animation = content.animate(
        [{ height: `${from}px`, opacity: expanding ? 0 : 1 }, { height: `${to}px`, opacity: expanding ? 1 : 0 }],
        { duration: 220, easing: "ease-out" }
      );
      const settle = () => {
        // 手风琴切换到另一道时，旧动画不能再次打开刚合起的食记。
        finish(expanding && details.open);
        animation = null;
      };
      animation.finished.then(settle, settle);
    });
  }

  function initialize() {
    const recipes = [...document.querySelectorAll(".recipe")];
    const count = document.querySelector("[data-food-count]");
    if (count) count.textContent = "本页收录 " + recipes.length + " 道早点";
    if (recipes.length) {
      function openLinkedRecipe() {
        const recipe = recipes.find(item => "#" + item.id === window.location.hash);
        if (recipe) recipe.querySelector("details").open = true;
      }
      openLinkedRecipe();
      window.addEventListener("hashchange", openLinkedRecipe);
    }
    // 工序说明只依赖页面内容。动效脚本不可用时，食记仍可翻阅。
    for (const recipe of recipes) initializeSteps(recipe);
    const motion = window.JiangchengMotion;
    if (!motion) return;
    for (const recipe of recipes) {
      animateDisclosure(recipe, motion);
      const canvas = recipe.querySelector(".steam-canvas");
      const steam = canvas ? createSteam(canvas, recipe, motion) : null;
      recipe.querySelector("details")?.addEventListener("toggle", event => steam?.setOpen(event.currentTarget.open));
    }
    for (const canvas of document.querySelectorAll("[data-steam], [data-mist]")) {
      const host = canvas.closest("[data-steam-host]") || canvas.parentElement;
      const steam = mount(canvas, host, motion, { open: true });
      canvas.closest("details")?.addEventListener("toggle", event => steam?.setOpen(event.currentTarget.open));
    }
  }

  window.JiangchengSteam = { createParticles, stepParticles, drawParticles, createSteam, createMist, mount, initialize };
  initialize();
})();
