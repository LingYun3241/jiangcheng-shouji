"use strict";

document.documentElement.classList.remove("no-js");

(() => {
  function observe() {
    const slot = document.querySelector("[data-model-src]");
    if (!slot) return;
    const prototype = slot.hasAttribute("data-model-prototype");
    if (prototype && new URLSearchParams(location.search).get("prototype") !== "3d") return;
    slot.hidden = false;
    slot.dataset.modelEnabled = "";

    function load() {
      const modelSource = new URL(slot.dataset.modelSrc, document.baseURI);
      for (const src of ["js/model-host.js", "js/model-gl.js" + modelSource.search, modelSource.href]) {
        const script = document.createElement("script");
        script.async = false;
        script.src = src;
        script.addEventListener("error", () => { slot.dataset.webgl = "unsupported"; }, { once: true });
        document.head.append(script);
      }
    }

    const start = () => window.JiangchengMotion.observeOnce(slot, load);
    if (slot.dataset.modelSlot === "river" && document.readyState !== "complete") {
      window.addEventListener("load", start, { once: true });
    } else start();
  }

  document.addEventListener("DOMContentLoaded", observe, { once: true });
})();
