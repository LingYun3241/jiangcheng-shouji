"use strict";

document.documentElement.classList.remove("no-js");

(() => {
  // file: 跨文档转场可能中断普通链接；课堂双击打开时不启用。
  if (["http:", "https:"].includes(window.location.protocol)
      && typeof document.startViewTransition === "function"
      && window.CSS?.supports?.("view-transition-name: none")) {
    const style = document.createElement("style");
    style.media = "(prefers-reduced-motion: no-preference)";
    style.textContent = "@view-transition { navigation: auto; }";
    document.head.append(style);
  }

  // 普通跳转和历史缓存返回都要反映本标签页的通行证状态。
  function updateNav(issued) {
    const link = document.querySelector('.masthead nav a[href="login.html"]');
    if (!link) return;
    link.textContent = issued ? "通行证" : "登录";
    link.title = issued ? "通行证，已登录，查看或退出" : "登录，领取演示通行证";
    link.setAttribute("aria-label", link.title);
  }

  window.JiangchengLoginNav = updateNav;
  window.addEventListener("pageshow", () => {
    try { updateNav(sessionStorage.getItem("jiangcheng-demo-pass") === "issued"); }
    catch { /* 会话不可读，保留静态入口。 */ }
  });

  function observe() {
    if (!window.JiangchengCarousel?.instance && document.querySelector("[data-carousel]")) {
      document.documentElement.classList.add("no-js");
    }
    if (!window.JiangchengMotion) return;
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
