"use strict";

(() => {
  const modes = ["auto", "dawn", "day", "dusk", "night"];
  const labels = {
    auto: "自动",
    dawn: "晨",
    day: "午",
    dusk: "暮",
    night: "夜"
  };
  const personalities = {
    index: "day",
    login: "day",
    scenery: "dusk",
    food: "dawn",
    culture: "night",
    guide: "day"
  };
  const storageKey = "jiangcheng-time-of-day";
  let mode = "auto";
  let switchElements = [];
  let urlOverride = "";

  function pageName() {
    const match = window.location.pathname.match(/\/([a-z-]+)(?:\.html)?$/i);
    return match ? match[1].toLowerCase() : "index";
  }

  function pagePersonality(name) {
    return personalities[name] || "day";
  }

  function resolve(selectedMode, page) {
    if (urlOverride) return urlOverride;
    return selectedMode === "auto" ? pagePersonality(page) : selectedMode;
  }

  function readUrlOverride() {
    try {
      const requested = new URLSearchParams(window.location.search).get("tod");
      return modes.includes(requested) && requested !== "auto" ? requested : "";
    } catch {
      return "";
    }
  }

  function readMode() {
    try {
      const stored = window.localStorage.getItem(storageKey);
      return modes.includes(stored) ? stored : "auto";
    } catch {
      return "auto";
    }
  }

  function apply() {
    const actual = resolve(mode, pageName());
    document.documentElement.dataset.tod = actual;
    document.documentElement.dataset.todMode = mode;
    for (const switchElement of switchElements) {
      for (const button of switchElement.children) {
        button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
      }
    }
  }

  function setMode(nextMode) {
    if (!modes.includes(nextMode)) return;
    mode = nextMode;
    try {
      window.localStorage.setItem(storageKey, nextMode);
    } catch {
      // 存储受限时保留当页选择。
    }
    apply();
    window.dispatchEvent(new window.CustomEvent("jiangcheng:time-change", {
      detail: { mode, actual: resolve(mode, pageName()) }
    }));
  }

  function createButton(buttonMode) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tod-option";
    button.dataset.mode = buttonMode;
    button.textContent = labels[buttonMode];
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => setMode(buttonMode));
    return button;
  }

  function renderSwitch() {
    switchElements = [...document.querySelectorAll("[data-tod-switch]")];
    for (const switchElement of switchElements) {
      switchElement.replaceChildren(...modes.map(createButton));
      switchElement.setAttribute("role", "group");
      switchElement.setAttribute("aria-label", "时段");
    }
  }

  function initialize() {
    mode = readMode();
    urlOverride = readUrlOverride();
    renderSwitch();
    apply();
  }

  window.JiangchengTime = {
    initialize,
    setMode,
    getMode: () => mode,
    getOverride: () => urlOverride,
    getActual: () => resolve(mode, pageName()),
    pagePersonality,
    resolve
  };

  if (typeof document.querySelectorAll === "function" && document.querySelector("[data-tod-switch]")) initialize();
})();
