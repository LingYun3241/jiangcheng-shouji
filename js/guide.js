"use strict";

(() => {
  // file 下跨文档过渡可能在检索结果页中断，保留普通锚点导航。
  if (window.location.protocol === "file:") {
    const style = document.createElement("style");
    style.textContent = "@view-transition { navigation: none; }";
    document.head.append(style);
  }

  const config = window.JIANGCHENG_GUIDE;
  const chat = document.querySelector("#guide-chat");
  const state = document.querySelector("#guide-state");
  const info = document.querySelector("#guide-info");
  const badge = document.querySelector("#guide-badge");
  const external = document.querySelector("#guide-external");
  const retry = document.querySelector("#guide-retry");
  const embed = document.querySelector("#guide-embed");
  const kiosk = document.querySelector("#guide-kiosk");
  const embedTimeout = 12000;
  let currentAttempt = null;
  const statusElement = document.querySelector("[data-guide-status]");

  const statusSemantics = {
    idle: "empty",
    loading: "loading",
    "embedded-unverified": "neutral",
    failure: "error",
    offline: "offline"
  };

  function publicUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password) return url.href;
    } catch {
      // 空值和无效地址保留在未加载状态。
    }
    return "";
  }

  function showState(name, title, detail) {
    embed.hidden = name !== "loading" && name !== "embedded-unverified";
    retry.textContent = name === "idle" ? "加载在线导游" : "重新加载";
    state.textContent = title;
    info.textContent = detail;
    info.hidden = name === "embedded-unverified";
    state.title = detail;
    if (kiosk) kiosk.dataset.state = name;
    if (window.JiangchengStatus) {
      window.JiangchengStatus.set(statusElement, {
        state: statusSemantics[name] || "neutral",
        title,
        detail
      });
    } else if (statusElement) {
      statusElement.dataset.state = statusSemantics[name] || "neutral";
    }
  }

  // 手记和路线始终可用。只在读者主动选择后请求第三方，不做跨域探测。
  const share = publicUrl(config?.shareUrl);
  const address = config?.mode === "iframe" ? publicUrl(config.embedUrl) : "";

  function cancelAttempt() {
    if (!currentAttempt) return;
    clearTimeout(currentAttempt.timer);
    currentAttempt.frame.remove();
    currentAttempt = null;
  }

  function setUnloaded() {
    cancelAttempt();
    if (config?.status !== "ready" || !share) {
      showState("failure", "导游链接不可用", "可改用站内手记和路线笺。");
      return;
    }
    external.href = share;
    external.hidden = false;
    badge.textContent = config.platform || "第三方平台";
    badge.hidden = false;
    retry.hidden = !address;

    if (!address) {
      showState("idle", "仅支持新窗口", "请通过新窗口访问在线导游。");
    } else if (!navigator.onLine) {
      showState("offline", "已离线", "联网后可重新加载。站内检索、下载路线和复制提问仍可使用。");
    } else {
      showState("idle", "导游尚未加载", "点击后才连接第三方 Dify，请勿提供个人隐私信息。收起面板会关闭对话。");
    }
  }

  function startAttempt() {
    chat.open = true;
    if (!navigator.onLine || !address || retry.hidden) return setUnloaded();
    cancelAttempt();

    const frame = document.createElement("iframe");
    frame.title = "江城小导游智能体";
    frame.className = "is-loading";
    frame.referrerPolicy = "no-referrer";
    frame.tabIndex = -1;
    const attempt = { frame, timer: 0 };
    currentAttempt = attempt;

    function fail(title, detail) {
      if (currentAttempt !== attempt) return;
      cancelAttempt();
      showState("failure", title, detail);
    }

    frame.addEventListener("load", () => {
      if (currentAttempt !== attempt) return;
      clearTimeout(attempt.timer);
      frame.classList.remove("is-loading");
      frame.removeAttribute("tabindex");
      // 跨域 iframe 即便显示浏览器错误页也可能触发 load。
      showState("embedded-unverified", "服务未验证", "若无法提问，请重试或在新窗口打开导游。");
    });
    frame.addEventListener("error", () => fail("导游嵌入加载失败", "请重试或在新窗口打开导游。"));
    attempt.timer = setTimeout(() => {
      fail("导游嵌入超时", "已等待 12 秒。请重试或在新窗口打开导游。");
    }, embedTimeout);
    showState("loading", "正在加载", "最多等待 12 秒，站内手记检索仍可使用。");
    frame.src = address;
    embed.append(frame);
  }

  retry.addEventListener("click", startAttempt);
  chat.addEventListener("toggle", () => {
    if (!chat.open && currentAttempt) setUnloaded();
  });
  window.addEventListener("offline", () => {
    cancelAttempt();
    showState("offline", "已离线", "联网后可重新加载，站内手记检索仍可使用。");
  });
  window.addEventListener("online", () => {
    if (!currentAttempt) setUnloaded();
  });
  window.addEventListener("pagehide", setUnloaded);
  window.addEventListener("pageshow", event => {
    if (event.persisted) setUnloaded();
  });
  setUnloaded();

  // 直接复用页面上的路线文字，避免下载版与展示版脱节。
  for (const sheet of document.querySelectorAll(".walk-sheet")) {
    const download = sheet.querySelector("a[download]");
    const title = sheet.querySelector("summary").textContent.trim().replace(/^(\d+)/, "$1 · ");
    const lines = [...sheet.querySelectorAll("li")].map((step, index) => (index + 1) + ". " + step.textContent.trim());
    const note = document.querySelector(".walk-note").textContent;
    const text = ["江城手记 / " + title, "", ...lines, "", note].join("\r\n");
    download.href = "data:text/plain;charset=utf-8," + encodeURIComponent("\uFEFF" + text);
    download.hidden = false;
  }

  const copyStatus = document.querySelector("#copy-status");
  const copyStatusIcon = document.querySelector("#copy-status-icon");
  const copyFeedback = document.querySelector("#copy-feedback");
  const manualCopy = document.querySelector("#copy-manual");
  let copyFeedbackTimer = 0;
  const prompts = document.querySelector(".guide-prompts");
  if (prompts) prompts.hidden = false;

  function setCopyState(name, icon, message) {
    copyStatus.textContent = message;
    copyStatusIcon.textContent = icon;
    copyFeedback.dataset.state = name;
  }

  function setButtonLabel(button, text) {
    const label = button.querySelector(".copy-button-label");
    const title = button.closest(".question-item").querySelector(".question-button").querySelector("strong");
    if (title) button.setAttribute("aria-label", text + "：" + title.textContent);
    if (label) label.textContent = text;
    else button.textContent = text;
  }

  function showCopyFeedback(button, question) {
    const questionButton = button.closest(".question-item").querySelector(".question-button");
    clearTimeout(copyFeedbackTimer);
    for (const other of document.querySelectorAll(".copy-button")) {
      setButtonLabel(other, "复制问题");
      other.classList.remove("is-copied");
      other.closest(".question-item").querySelector(".question-button").classList.remove("is-selected");
    }
    setButtonLabel(button, "已复制");
    button.classList.add("is-copied");
    questionButton.classList.add("is-selected");
    setCopyState("ready", "✓", "已复制提问：" + question);
    copyFeedbackTimer = setTimeout(() => {
      setButtonLabel(button, "复制问题");
      button.classList.remove("is-copied");
      questionButton.classList.remove("is-selected");
    }, 1500);
  }

  async function copyQuestion(button) {
    const prompt = button.closest(".question-item").querySelector(".question-button");
    const question = prompt.dataset.question;
    try {
      await navigator.clipboard.writeText(question);
      manualCopy.hidden = true;
      showCopyFeedback(button, question);
    } catch {
      manualCopy.value = question;
      manualCopy.hidden = false;
      manualCopy.focus();
      manualCopy.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* 保留手动选区 */ }
      if (copied) {
        manualCopy.hidden = true;
        button.focus();
        showCopyFeedback(button, question);
      } else {
        setCopyState("error", "!", "已选中提问，请按 Ctrl+C、⌘C 或长按手动复制。");
      }
    }
  }

  for (const button of document.querySelectorAll(".copy-button")) {
    button.addEventListener("click", () => copyQuestion(button));
    button.closest(".question-item").querySelector(".question-button")
      .addEventListener("click", () => copyQuestion(button));
  }
})();
