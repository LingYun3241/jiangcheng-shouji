"use strict";

(() => {
  const icons = {
    loading: "…",
    ready: "✓",
    empty: "○",
    error: "!",
    offline: "!",
    neutral: "○"
  };

  function set(element, options) {
    if (!element) return;
    element.dataset.state = options.state;
    element.hidden = false;
    const title = element.querySelector("[data-status-title]");
    const detail = element.querySelector("[data-status-detail]");
    const icon = element.querySelector("[data-status-icon]");
    if (title) title.textContent = options.title || "";
    if (detail) detail.textContent = options.detail ?? options.message ?? "";
    if (icon) icon.textContent = options.icon ?? icons[options.state] ?? "";
    if (!title && !detail && options.message !== undefined) element.textContent = options.message;
  }

  function clear(element) {
    if (!element) return;
    element.hidden = true;
  }

  window.JiangchengStatus = { set, clear, icons };
})();
