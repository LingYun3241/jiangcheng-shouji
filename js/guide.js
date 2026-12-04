"use strict";

const config = window.JIANGCHENG_GUIDE;
const state = document.querySelector("#guide-state");
const info = document.querySelector("#guide-info");
const badge = document.querySelector("#guide-badge");
const external = document.querySelector("#guide-external");
const embed = document.querySelector("#guide-embed");

function publicUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    // 空值和无效地址保留在待接入状态。
  }
  return "";
}

function initializeGuide() {
  if (config?.status !== "ready") {
    state.textContent = "导游待接入";
    return;
  }
  const share = publicUrl(config.shareUrl);
  const address = config.mode === "iframe" ? publicUrl(config.embedUrl) : "";
  if (!share) {
    state.textContent = "导游链接不可用";
    info.textContent = "配置需要一个有效的 HTTPS 官方分享链接，请检查 guide-config.js。";
    return;
  }
  const platform = config.platform || "第三方平台";
  external.href = share;
  external.hidden = false;
  badge.textContent = platform;
  badge.hidden = false;
  if (!address) {
    state.textContent = "通过官方页面访问导游";
    info.textContent = config.mode === "iframe"
      ? "嵌入地址缺失或格式无效，可以使用官方分享链接。"
      : "请选择在新窗口打开导游。访问权限由平台提供。";
    return;
  }

  if (!navigator.onLine) {
    state.textContent = "当前处于离线状态";
    info.textContent = "联网后可在新窗口打开导游，或刷新本页。";
    return;
  }

  state.textContent = "正在加载江城小导游";
  info.textContent = "如果聊天区空白或提示无法访问，请在新窗口打开导游。";
  const frame = document.createElement("iframe");
  frame.title = "江城小导游智能体";
  frame.allow = "microphone;clipboard-write";
  frame.className = "is-loading";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.tabIndex = -1;

  function showFallback(message) {
    clearTimeout(timer);
    frame.remove();
    embed.hidden = true;
    state.textContent = message;
  }

  const timer = setTimeout(() => showFallback("嵌入超时，请在新窗口打开导游"), 12000);
  frame.addEventListener("error", () => showFallback("嵌入加载失败，请在新窗口打开导游"), { once: true });
  frame.addEventListener("load", () => {
    clearTimeout(timer);
    // 浏览器的跨域 load 事件无法证明平台页面成功显示。
    state.textContent = "导游聊天区";
    frame.classList.remove("is-loading");
    frame.removeAttribute("tabindex");
  }, { once: true });
  frame.src = address;
  embed.append(frame);
  embed.hidden = false;
}

initializeGuide();

const copyStatus = document.querySelector("#copy-status");
const manualCopy = document.querySelector("#copy-manual");

for (const button of document.querySelectorAll(".copy-button")) {
  button.addEventListener("click", async () => {
    const question = button.previousElementSibling.textContent;
    try {
      await navigator.clipboard.writeText(question);
      manualCopy.hidden = true;
      copyStatus.textContent = "已复制：" + question;
    } catch {
      manualCopy.value = question;
      manualCopy.hidden = false;
      manualCopy.focus();
      manualCopy.select();
      if (document.execCommand("copy")) {
        manualCopy.hidden = true;
        button.focus();
        copyStatus.textContent = "已复制：" + question;
      } else {
        copyStatus.textContent = "已选中提问，请按 Ctrl+C、⌘C 或长按复制。";
      }
    }
  });
}
