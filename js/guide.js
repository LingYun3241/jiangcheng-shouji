"use strict";

// file 下跨文档过渡可能在检索结果页中断，保留普通锚点导航。
if (window.location.protocol === "file:") {
  const style = document.createElement("style");
  style.textContent = "@view-transition { navigation: none; }";
  document.head.append(style);
}

const config = window.JIANGCHENG_GUIDE;
const state = document.querySelector("#guide-state");
const info = document.querySelector("#guide-info");
const badge = document.querySelector("#guide-badge");
const external = document.querySelector("#guide-external");
const retry = document.querySelector("#guide-retry");
const embed = document.querySelector("#guide-embed");
const kiosk = document.querySelector("#guide-kiosk");
const embedTimeout = 12000;
let attemptId = 0;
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

function cancelAttempt() {
  if (!currentAttempt) return;
  clearTimeout(currentAttempt.timer);
  currentAttempt.controller.abort();
  currentAttempt.frame.removeEventListener("load", currentAttempt.onLoad);
  currentAttempt.frame.removeEventListener("error", currentAttempt.onError);
  currentAttempt.frame.remove();
  currentAttempt = null;
  embed.hidden = true;
}

function setUnloaded() {
  cancelAttempt();
  showState("idle", "导游尚未加载", "点击重试加载在线导游，或使用新窗口与站内手记检索。");
}

function showFailure(title, detail) {
  cancelAttempt();
  showState("failure", title, detail);
}

function startAttempt() {
  cancelAttempt();
  attemptId += 1;
  const id = attemptId;
  const share = publicUrl(config?.shareUrl);
  const address = config?.mode === "iframe" ? publicUrl(config.embedUrl) : "";

  if (config?.status !== "ready" || !share) {
    showState("failure", "导游链接不可用", "配置需要一个有效的 HTTPS 官方分享链接，请检查 guide-config.js。");
    return;
  }

  external.href = share;
  external.hidden = false;
  badge.textContent = config.platform || "第三方平台";
  badge.hidden = false;

  if (!address) {
    showState("idle", "通过官方页面访问导游", "嵌入地址缺失或格式无效，可以使用官方分享链接。");
    return;
  }

  if (!navigator.onLine) {
    showState("offline", "已离线", "联网后可重试加载导游；站内手记检索和复制提问仍可使用。");
    return;
  }

  const frame = document.createElement("iframe");
  frame.title = "江城小导游智能体";
  frame.allow = "microphone;clipboard-write";
  frame.className = "is-loading";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.tabIndex = -1;

  const attempt = {
    frame,
    timer: 0,
    controller: new AbortController(),
    finished: false,
    onLoad: null,
    onError: null
  };
  const isCurrent = () => currentAttempt === attempt && attemptId === id && !attempt.finished;
  const finishPreflight = () => {
    attempt.controller.abort();
  };
  attempt.onLoad = () => {
    if (!isCurrent()) return;
    attempt.finished = true;
    clearTimeout(attempt.timer);
    attempt.timer = 0;
    finishPreflight();
    frame.classList.remove("is-loading");
    frame.removeAttribute("tabindex");
    showState(
      "embedded-unverified",
      "服务未验证",
      "浏览器无法确认跨域聊天服务是否可用。页面空白或无法提问时，请重试或在新窗口打开导游。"
    );
  };
  attempt.onError = () => {
    if (!isCurrent()) return;
    showFailure("导游嵌入加载失败", "浏览器报告嵌入加载失败。可以重试，或在新窗口打开导游。");
  };

  frame.addEventListener("load", attempt.onLoad);
  frame.addEventListener("error", attempt.onError);
  attempt.timer = setTimeout(() => {
    if (!isCurrent()) return;
    showFailure("导游嵌入超时", "本次加载超过 12 秒。可以重试，或在新窗口打开导游。");
  }, embedTimeout);

  currentAttempt = attempt;
  showState("loading", "正在加载", "本次尝试最多等待 12 秒；站内手记检索始终可用。");
  frame.src = address;
  embed.append(frame);
  embed.hidden = false;

  if (typeof fetch === "function") {
    fetch(address, { method: "GET", signal: attempt.controller.signal, credentials: "omit" })
      .then(response => {
        const observable = response.type === "basic" || response.type === "cors";
        if (!isCurrent()) return;
        finishPreflight();
        if (!observable || response.ok) return;
        showFailure("导游服务预检失败", `预检收到 HTTP ${response.status}。可以重试，或在新窗口打开导游。`);
      })
      .catch(() => {
        // 跨域策略、CORS 和网络错误无法区分，保留 iframe 尝试。
      });
  }
}

retry.addEventListener("click", () => {
  document.querySelector("#guide-chat").open = true;
  startAttempt();
});
window.addEventListener("offline", () => {
  cancelAttempt();
  showState("offline", "已离线", "当前导游尝试已停止；联网后可重试，站内手记检索仍可使用。");
});
window.addEventListener("online", () => {
  if (!currentAttempt) setUnloaded();
});
window.addEventListener("pagehide", setUnloaded);
window.addEventListener("pageshow", event => {
  if (event.persisted && !currentAttempt) setUnloaded();
});

startAttempt();

const copyStatus = document.querySelector("#copy-status");
const copyStatusIcon = document.querySelector("#copy-status-icon");
const copyFeedback = document.querySelector("#copy-feedback");
const manualCopy = document.querySelector("#copy-manual");
let copyFeedbackTimer = 0;

function setCopyState(name, icon, message) {
  copyStatus.textContent = message;
  copyStatusIcon.textContent = icon;
  copyFeedback.dataset.state = name;
}

function setButtonLabel(button, text) {
  const label = button.querySelector(".copy-button-label");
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
