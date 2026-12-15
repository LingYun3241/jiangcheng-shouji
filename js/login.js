"use strict";

(() => {
  // 公开的课堂示例，只在浏览器内比较；不传送表单，不保存账号或密码。
  const demoAccount = "wuhan-demo";
  const demoPassword = "jiangcheng2026";
  const sessionKey = "jiangcheng-demo-pass";
  const get = id => document.querySelector("#" + id);
  const card = get("passport-card");
  const form = get("login-form");
  const account = get("account");
  const password = get("password");
  const fill = get("fill-demo");
  const toggle = get("toggle-password");
  const submit = get("login-submit");
  const feedback = get("login-feedback-status");
  const state = get("current-state");
  const issued = get("pass-issued");

  function showPass(signedIn, message = "", animate = false) {
    get("pass-heading").textContent = signedIn ? "欢迎来武汉" : "旅人通行证";
    get("pass-help").hidden = signedIn;
    form.hidden = signedIn;
    issued.hidden = !signedIn;
    state.classList.toggle("visually-hidden", signedIn && !message);
    state.textContent = message || (signedIn ? "当前登录状态：已登录（wuhan-demo）。" : "当前登录状态：未登录。");
    window.JiangchengLoginNav?.(signedIn);

    const pass = window.JiangchengPass;
    if (pass && animate) {
      submit.disabled = true;
      pass.lockSubmit(() => { submit.disabled = false; });
      if (signedIn) pass.showIssued();
      else pass.showForm();
    } else if (pass) {
      pass.restore(signedIn);
    } else {
      // 动效脚本未加载时，仍能用 CSS 完成签发和退出。
      card.classList.toggle("is-issued", signedIn);
      card.querySelector(".pass-face-front").inert = signedIn;
      card.querySelector(".pass-face-back").inert = !signedIn;
    }
  }

  function restore() {
    try {
      showPass(sessionStorage.getItem(sessionKey) === "issued");
    } catch {
      showPass(false, "浏览器限制了会话存储。仍可演示登录，刷新后需要重新领取。");
    }
  }

  function setFeedback(message = "") {
    const status = message ? "error" : "idle";
    if (window.JiangchengStatus) {
      window.JiangchengStatus.set(feedback, { state: status, message, icon: message ? "!" : "" });
    } else {
      feedback.dataset.state = status;
      get("login-feedback").textContent = message;
      get("login-feedback-icon").textContent = message ? "!" : "";
    }
  }

  function clearFeedback() {
    setFeedback();
    for (const field of [account, password]) {
      field.removeAttribute("aria-invalid");
      get(field.id + "-error").textContent = "";
      get(field.id + "-error-icon").textContent = "";
    }
  }

  function showError(message, fields) {
    setFeedback(message);
    for (const field of fields) {
      field.setAttribute("aria-invalid", "true");
      get(field.id + "-error-icon").textContent = "!";
      if (!field.value.trim()) {
        get(field.id + "-error").textContent = field === account ? "请输入账号。" : "请输入密码。";
      }
    }
    fields[0].focus();
  }

  function revealPassword(visible) {
    password.type = visible ? "text" : "password";
    toggle.textContent = visible ? "隐藏密码" : "显示密码";
  }

  function resetForm() {
    form.reset();
    revealPassword(false);
    clearFeedback();
  }

  fill.addEventListener("click", () => {
    clearFeedback();
    revealPassword(false);
    account.value = demoAccount;
    password.value = demoPassword;
    submit.focus();
  });
  toggle.addEventListener("click", () => revealPassword(password.type === "password"));
  form.addEventListener("input", clearFeedback);

  form.addEventListener("submit", event => {
    event.preventDefault();
    if (submit.disabled || form.hidden) return;
    clearFeedback();
    const missing = [account, password].filter(field => !field.value.trim());
    if (missing.length) {
      const message = missing.length === 2 ? "请输入账号和密码。" :
        missing[0] === account ? "请输入账号。" : "请输入密码。";
      showError(message, missing);
      return;
    }
    if (account.value.trim() !== demoAccount || password.value !== demoPassword) {
      showError("账号或密码不正确，请核对公开演示凭据。", [account, password]);
      return;
    }
    let message = "";
    try {
      sessionStorage.setItem(sessionKey, "issued");
    } catch {
      message = "已登录，仅本页有效。浏览器限制了会话存储，刷新后需要重新领取。";
    }
    resetForm();
    showPass(true, message, true);
    get("login-success").focus();
  });

  get("logout").addEventListener("click", () => {
    let message = "已退出。当前登录状态：未登录。";
    try {
      sessionStorage.removeItem(sessionKey);
    } catch {
      message = "已退出当前页面的演示登录。浏览器限制了会话存储。";
    }
    resetForm();
    showPass(false, message, true);
    account.focus();
  });

  // 避免返回旧页面时残留密码或恢复已经退出的通行证。
  window.addEventListener("pagehide", resetForm);
  window.addEventListener("pageshow", event => {
    if (event.persisted) restore();
  });
  restore();
  get("login-unavailable").hidden = true;
  for (const control of [account, password, fill, toggle, submit]) control.disabled = false;
})();
