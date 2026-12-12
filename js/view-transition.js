"use strict";

(() => {
  const root = document.documentElement;
  const nativeSupported = window.location.protocol !== "file:"
    && typeof document.startViewTransition === "function"
    && window.CSS?.supports?.("view-transition-name: none");
  root.dataset.viewTransition = nativeSupported ? "native" : "fallback";

  function arrive() {
    root.classList.add("is-arriving");
    window.setTimeout(() => root.classList.remove("is-arriving"), 220);
  }

  window.addEventListener("pageshow", arrive);
  window.JiangchengViewTransition = { nativeSupported };
})();
