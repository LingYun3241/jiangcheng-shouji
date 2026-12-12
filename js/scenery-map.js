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
      card.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      card.querySelector("h2")?.focus({ preventScroll: true });
    }

    for (const button of buttons) {
      button.addEventListener("click", () => focusPlace(button.dataset.mapTarget));
    }

    function setState(visibleIds) {
      const visible = new Set(visibleIds);
      for (const button of buttons) {
        const matches = visible.has(button.dataset.mapTarget);
        button.dataset.state = matches ? "match" : "out";
        button.disabled = !matches;
        button.setAttribute("aria-pressed", String(matches));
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

    if (!motion || motion.reduced() || typeof window.IntersectionObserver !== "function") {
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
