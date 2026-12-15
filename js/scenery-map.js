"use strict";

(() => {
  function createController({ section, buttons, links, points, cards, reduced }) {
    const buttonGroup = buttons[0]?.parentElement;
    const linkGroup = links[0]?.parentElement;
    if (buttonGroup) buttonGroup.hidden = false;
    if (linkGroup) linkGroup.hidden = true;
    for (const link of links) link.hidden = true;
    for (const button of buttons) button.hidden = false;

    function focusPlace(placeId) {
      const card = cards.get(placeId);
      if (!card || card.hidden) return;
      const details = card.querySelector("details");
      if (details) details.open = true;
      card.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      card.querySelector("h2")?.focus({ preventScroll: true });
    }

    for (const button of buttons) {
      const point = points.find(item => item.dataset.mapPoint === button.dataset.mapTarget);
      const visit = () => {
        if (!button.disabled) focusPlace(button.dataset.mapTarget);
      };
      button.addEventListener("click", visit);
      if (!point) continue;
      // 鼠标与触屏可点图，键盘使用下方对应的原生按钮，避免重复焦点。
      point.addEventListener("click", visit);
      function highlight(active) {
        point.dataset.active = button.dataset.active = String(active && !button.disabled);
      }
      for (const item of [button, point]) {
        item.addEventListener("pointerenter", () => highlight(true));
        item.addEventListener("pointerleave", () => highlight(false));
      }
      button.addEventListener("focus", () => highlight(true));
      button.addEventListener("blur", () => highlight(false));
    }

    function setState(visibleIds) {
      const visible = new Set(visibleIds);
      for (const button of buttons) {
        const matches = visible.has(button.dataset.mapTarget);
        button.dataset.state = matches ? "match" : "out";
        button.disabled = !matches;
      }
      for (const point of points) {
        point.dataset.state = visible.has(point.dataset.mapPoint) ? "match" : "out";
      }
      section.dataset.empty = String(visible.size === 0);
    }

    return { setState };
  }

  function drawPaths(section) {
    const paths = [...section.querySelectorAll("[data-map-draw]")];
    const motion = window.JiangchengMotion;
    if (paths.length === 0) return;

    function finish() {
      for (const path of paths) {
        path.style.strokeDasharray = "1";
        path.style.strokeDashoffset = "0";
      }
      section.dataset.drawn = "true";
    }

    if (!motion || motion.reduced() || !window.IntersectionObserver || !paths.every(path => path.animate)) {
      finish();
      return;
    }

    for (const path of paths) {
      path.style.strokeDasharray = "1";
      path.style.strokeDashoffset = "1";
    }
    motion.observeOnce(section, () => {
      paths.forEach((path, index) => {
        const animation = path.animate(
          [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
          { duration: 600, delay: index * 120, fill: "forwards", easing: "ease-out" }
        );
        animation.addEventListener("finish", () => {
          path.style.strokeDashoffset = "0";
        });
      });
      section.dataset.drawn = "true";
    });
  }

  function initialize() {
    const section = document.querySelector("[data-scenery-map]");
    if (!section) return null;
    const cards = new Map(
      [...document.querySelectorAll(".place[id]")].map(card => [card.id, card])
    );
    const controller = createController({
      section,
      buttons: [...section.querySelectorAll("[data-map-target]")],
      links: [...section.querySelectorAll("[data-map-link]")],
      points: [...section.querySelectorAll("[data-map-point]")],
      cards,
      reduced: () => window.JiangchengMotion?.reduced() ?? false
    });
    drawPaths(section);
    window.JiangchengSceneryMap.controller = controller;
    return controller;
  }

  window.JiangchengSceneryMap = { createController, initialize, controller: null };
  initialize();
})();
