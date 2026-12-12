"use strict";

(() => {
  const size = 256;
  let attempted = false;
  const strengths = { dawn: 0.55, day: 0.4, dusk: 0.6, night: 0.25 };

  function applyStrength(root) {
    const tod = root.dataset.tod || "day";
    root.style.setProperty("--paper-fiber-strength", String(strengths[tod] ?? strengths.day));
  }

  function applyTextMask(root) {
    const content = document.querySelector("main");
    if (!content || typeof content.getBoundingClientRect !== "function") return;
    const viewport = window.innerWidth || 1;
    const bounds = content.getBoundingClientRect();
    const round = value => Number(value.toFixed(3));
    const start = round(Math.max(0, Math.min(100, (bounds.left / viewport) * 100)));
    const end = round(Math.max(start, Math.min(100, (bounds.right / viewport) * 100)));
    const innerStart = round(Math.min(100, start + 1.5));
    const innerEnd = round(Math.max(0, end - 1.5));
    const gradient = `linear-gradient(90deg, #000 0 ${start}%, transparent ${innerStart}% ${innerEnd}%, #000 ${end}% 100%)`;
    root.style.setProperty("--paper-fiber-mask", gradient);
  }

  function generate() {
    if (attempted) return;
    attempted = true;
    const root = document.documentElement;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D unavailable");
      const image = context.createImageData(size, size);
      for (let index = 0; index < image.data.length; index += 4) {
        const pixel = index / 4;
        const x = pixel % size;
        const y = Math.floor(pixel / size);
        const fiber = Math.sin((x + y * 0.35) * 0.52) * 5 + Math.cos((y - x * 0.2) * 0.37) * 4;
        const value = Math.max(0, Math.min(255, 128 + fiber));
        image.data[index] = value;
        image.data[index + 1] = value;
        image.data[index + 2] = value;
        image.data[index + 3] = 18;
      }
      context.putImageData(image, 0, 0);
      root.style.setProperty("--paper-fiber", `url("${canvas.toDataURL("image/png")}")`);
      applyStrength(root);
      applyTextMask(root);
      root.dataset.paperTexture = "ready";
    } catch {
      root.dataset.paperTexture = "fallback";
    }
  }

  function schedule() {
    const root = document.documentElement;
    if (root.dataset.paperTexture) return;
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(generate);
    else window.setTimeout(generate, 0);
  }

  window.JiangchengPaper = { schedule };
  schedule();
  window.addEventListener("resize", () => applyTextMask(document.documentElement));
  window.addEventListener("jiangcheng:time-change", () => applyStrength(document.documentElement));
})();
