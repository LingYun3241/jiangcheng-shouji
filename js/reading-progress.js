"use strict";

(() => {
  const progress = document.querySelector("[data-reading-progress]");
  const links = [...document.querySelectorAll(".contents a[href^='#']")];
  const sections = [...document.querySelectorAll("main section[id]")];
  const sourceDetails = document.querySelector("#sources-details");
  const stages = [...document.querySelectorAll("[data-truss-stage]")];
  const timelineItems = [...document.querySelectorAll("[data-bridge-timeline] > li")];
  const timelineNodes = [...document.querySelectorAll("[data-timeline-node]")];
  const bridgeModel = document.querySelector('[data-model-slot="culture-bridge"]');
  const mapFigures = [...document.querySelectorAll("[data-map-figure]")];
  let selectedStage = null;
  let currentSection = null;

  function reduced() {
    return window.JiangchengMotion?.reduced() ?? false;
  }

  function updateProgress() {
    if (!progress) return;
    const scrollable = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    progress.value = String(ratio);
    progress.setAttribute("aria-valuetext", `已阅读 ${Math.round(ratio * 100)}%`);
    progress.classList.toggle("is-reading", window.scrollY > 0);
  }

  function updateContents() {
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    const current = sections.filter(section => section.getBoundingClientRect().top <= window.innerHeight * .3).at(-1);
    const activeId = atEnd ? sections.at(-1)?.id : (current || sections[0])?.id;
    if (currentSection === activeId) return;
    currentSection = activeId;
    for (const link of links) {
      const current = link.hash === "#" + activeId;
      link.classList.toggle("current", current);
      link.setAttribute?.("aria-current", current ? "location" : "false");
    }
  }

  function setActiveStage(count, ratio) {
    const activeCount = Math.min(stages.length, Math.max(1, count));
    if (bridgeModel?.dataset.progress === String(ratio) && timelineNodes[activeCount - 1]?.getAttribute("aria-current") === "true") return;
    stages.forEach((stage, index) => stage.classList.toggle("active", index < activeCount));
    timelineItems.forEach((item, index) => item.classList.toggle("active", index < activeCount));
    timelineNodes.forEach((node, index) => node.setAttribute("aria-current", String(index + 1 === activeCount)));
    if (bridgeModel) {
      bridgeModel.dataset.stage = String(activeCount);
      bridgeModel.dataset.progress = String(ratio);
      bridgeModel.dispatchEvent(new Event("jiangcheng:bridge-stage"));
    }
  }

  function updateBridge() {
    if (selectedStage !== null || stages.length === 0 || timelineItems.length === 0) return;
    const bridge = document.querySelector("#bridge");
    if (!bridge) return;
    const bounds = (bridgeModel?.offsetHeight ? bridgeModel : bridge).getBoundingClientRect();
    const progressRatio = Math.min(1, Math.max(0, (window.innerHeight * 0.7 - bounds.top) / Math.max(1, bounds.height)));
    setActiveStage(Math.ceil(progressRatio * stages.length), progressRatio);
  }

  function locateStage(index) {
    selectedStage = index + 1;
    setActiveStage(selectedStage, selectedStage / stages.length);
    if (bridgeModel?.offsetHeight && bridgeModel.getBoundingClientRect().bottom > window.innerHeight) {
      bridgeModel.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "nearest" });
    }
  }

  function initializeTimeline() {
    timelineNodes.forEach((node, index) => {
      node.addEventListener("click", () => locateStage(index));
      node.addEventListener("keydown", event => {
        const offsets = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        let nextIndex = index;
        if (event.key in offsets) nextIndex = (index + offsets[event.key] + timelineNodes.length) % timelineNodes.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = timelineNodes.length - 1;
        else return;
        event.preventDefault();
        timelineNodes[nextIndex].focus();
        locateStage(nextIndex);
      });
    });
  }

  function openSourcesFromHash() {
    const hash = window.location.hash;
    if (sourceDetails && (hash === "#sources" || hash.startsWith("#source-"))) sourceDetails.open = true;
    const stageIndex = timelineItems.findIndex(item => item.id && "#" + item.id === hash);
    if (stageIndex >= 0) locateStage(stageIndex);
    if (hash.startsWith("#source-")) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: "start" });
  }

  function finishMap(figure) {
    for (const path of figure.querySelectorAll("[data-river-path]")) {
      path.style.strokeDasharray = "1";
      path.style.strokeDashoffset = "0";
    }
    for (const layer of figure.querySelectorAll("[data-map-layer]")) layer.style.opacity = "1";
    figure.dataset.drawState = "complete";
    const pressed = figure.querySelector?.('[data-map-legend][aria-pressed="true"]');
    if (pressed) setLegend(figure, pressed);
    figure.classList.add("is-drawn");
  }

  function prepareMap(figure) {
    for (const path of figure.querySelectorAll("[data-river-path]")) {
      path.style.strokeDasharray = "1";
      path.style.strokeDashoffset = "1";
    }
    for (const layer of figure.querySelectorAll("[data-map-layer]")) layer.style.opacity = "0";
    figure.dataset.drawState = "pending";
  }

  function drawMap(figure) {
    const paths = [...figure.querySelectorAll("[data-river-path]")];
    const layers = [...figure.querySelectorAll("[data-map-layer]")];
    const animations = [];
    paths.forEach((path, index) => {
      animations.push(path.animate(
        [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
        { duration: 700, delay: index * 260, fill: "forwards", easing: "ease-in-out" }
      ));
    });
    layers.forEach((layer, index) => {
      animations.push(layer.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { duration: 320, delay: paths.length * 260 + index * 180, fill: "forwards", easing: "ease-out" }
      ));
    });
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      animations.forEach(animation => animation.cancel?.());
      finishMap(figure);
    });
  }

  function setLegend(figure, selected) {
    const buttons = [...figure.querySelectorAll("[data-map-legend]")];
    for (const button of buttons) button.setAttribute("aria-pressed", String(button === selected));
    const key = selected?.dataset.mapLegend;
    figure.dataset.legend = key || "";
    const note = figure.querySelector("[data-map-note]");
    if (note) note.textContent = selected?.dataset.note || selected?.textContent || "两江三镇";
    for (const district of figure.querySelectorAll("[data-district]")) {
      district.classList.toggle("selected", district.dataset.district === key);
    }
    const town = ["hankou", "hanyang", "wuchang"].includes(key);
    for (const path of figure.querySelectorAll("[data-river-path]")) {
      path.style.opacity = !key || town || path.dataset.riverPath === key ? "1" : ".65";
    }
    for (const layer of figure.querySelectorAll("[data-map-layer]")) {
      layer.style.opacity = !key || town || layer.dataset.mapLayer === key ? "1" : ".62";
    }
  }

  function initializeLegend(figure) {
    const buttons = [...figure.querySelectorAll("[data-map-legend]")];
    for (const district of figure.querySelectorAll("[data-district]")) {
      district.addEventListener("click", () => buttons.find(button => button.dataset.mapLegend === district.dataset.district)?.click());
    }
    buttons.forEach((button, index) => {
      button.addEventListener("click", () => setLegend(figure, button.getAttribute("aria-pressed") === "true" ? null : button));
      button.addEventListener("keydown", event => {
        const offsets = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        if (!(event.key in offsets)) return;
        event.preventDefault();
        buttons[(index + offsets[event.key] + buttons.length) % buttons.length].focus();
      });
    });
  }

  function initializeMaps() {
    const motion = window.JiangchengMotion;
    for (const figure of mapFigures) {
      initializeLegend(figure);
      const canAnimate = typeof figure.querySelectorAll === "function"
        && [...figure.querySelectorAll("[data-river-path]")].every(path => typeof path.animate === "function");
      if (!motion || motion.reduced() || typeof window.IntersectionObserver !== "function" || !canAnimate) {
        finishMap(figure);
        continue;
      }
      prepareMap(figure);
      motion.observeOnce(figure, () => drawMap(figure));
    }
  }

  function update() {
    updateProgress();
    updateContents();
    updateBridge();
  }

  let scheduled = false;
  function scheduleUpdate() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      update();
    });
  }

  function releaseStage() {
    selectedStage = null;
  }

  update();
  openSourcesFromHash();
  if (bridgeModel) {
    const details = document.querySelector(".culture-truss-details");
    const showDiagram = () => {
      if (["unsupported", "lost", "disposed"].includes(bridgeModel.dataset.webgl)) details.open = true;
    };
    new MutationObserver(showDiagram).observe(bridgeModel, { attributes: true, attributeFilter: ["data-webgl"] });
    showDiagram();
  }
  initializeTimeline();
  initializeMaps();
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  window.addEventListener("hashchange", openSourcesFromHash);
  window.addEventListener("wheel", releaseStage, { passive: true });
  window.addEventListener("touchmove", releaseStage, { passive: true });
  window.addEventListener("keydown", event => {
    if (!event.defaultPrevented && ["PageUp", "PageDown", "ArrowUp", "ArrowDown", "Home", "End", " "].includes(event.key)) releaseStage();
  });
})();
