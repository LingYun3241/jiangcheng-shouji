"use strict";

const demoAccount = "wuhan-demo";
const demoPassword = "jiangcheng2026";
const sessionKey = "jiangcheng-demo-pass";
const form = document.querySelector("#login-form");
const account = document.querySelector("#account");
const password = document.querySelector("#password");
const toggle = document.querySelector("#toggle-password");
const feedback = document.querySelector("#login-feedback");
const feedbackStatus = document.querySelector("#login-feedback-status");
const feedbackIcon = document.querySelector("#login-feedback-icon");
const accountError = document.querySelector("#account-error");
const passwordError = document.querySelector("#password-error");
const accountErrorIcon = document.querySelector("#account-error-icon");
const passwordErrorIcon = document.querySelector("#password-error-icon");
const submit = document.querySelector("#login-submit");
const issued = document.querySelector("#pass-issued");
const state = document.querySelector("#current-state");
const success = document.querySelector("#login-success");
const logout = document.querySelector("#logout");
const signedInMessage = "当前登录状态：已登录（wuhan-demo）。";

function setSignedIn(signedIn, message) {
  form.hidden = signedIn;
  issued.hidden = !signedIn;
  state.hidden = false;
  state.classList.toggle("visually-hidden", signedIn && (!message || message === signedInMessage));
  state.textContent = message || (signedIn ? signedInMessage : "当前登录状态：未登录。");
}

function clearFeedback() {
  setFeedback("", "idle");
  accountError.textContent = "";
  passwordError.textContent = "";
  accountErrorIcon.textContent = "";
  passwordErrorIcon.textContent = "";
  account.removeAttribute("aria-invalid");
  password.removeAttribute("aria-invalid");
}

function setFeedback(message, state) {
  if (window.JiangchengStatus) {
    window.JiangchengStatus.set(feedbackStatus, { state, message, icon: state === "error" ? "!" : "" });
  } else {
    feedback.textContent = message;
    feedbackStatus.dataset.state = state;
    feedbackIcon.textContent = state === "error" ? "!" : "";
  }
}

function showError(message, fields, fieldMessages) {
  setFeedback(message, "error");
  for (const field of fields) field.setAttribute("aria-invalid", "true");
  if (fields.includes(account)) accountErrorIcon.textContent = "!";
  if (fields.includes(password)) passwordErrorIcon.textContent = "!";
  for (const [field, text] of fieldMessages) {
    const target = field === account ? accountError : passwordError;
    target.textContent = text;
  }
  fields[0].focus();
}

function setPasswordVisibility(visible) {
  password.type = visible ? "text" : "password";
  toggle.textContent = visible ? "隐藏密码" : "显示密码";
}

try {
  const signedIn = sessionStorage.getItem(sessionKey) === "issued";
  setSignedIn(signedIn, signedIn ? signedInMessage : "");
  if (signedIn && window.JiangchengPass) window.JiangchengPass.showIssued();
} catch {
  setSignedIn(false, "当前浏览器限制会话存储。仍可演示登录，刷新后需要重新登录。");
}

toggle.addEventListener("click", () => setPasswordVisibility(password.type === "password"));
form.addEventListener("input", clearFeedback);
form.addEventListener("submit", event => {
  event.preventDefault();
  if (submit.disabled) return;
  clearFeedback();
  const name = account.value.trim();
  if (!name || !password.value) {
    const fields = [!name && account, !password.value && password].filter(Boolean);
    const message = fields.length === 2 ? "请输入账号和密码。" : (!name ? "请输入账号。" : "请输入密码。");
    const fieldMessages = [];
    if (!name) fieldMessages.push([account, "请输入账号。"]);
    if (!password.value) fieldMessages.push([password, "请输入密码。"]);
    showError(message, fields, fieldMessages);
    return;
  }
  if (name !== demoAccount || password.value !== demoPassword) {
    showError("账号或密码不正确，请核对公开演示凭据。", [account, password], []);
    return;
  }
  let message = "";
  try {
    sessionStorage.setItem(sessionKey, "issued");
  } catch {
    message = "浏览器限制了会话存储，刷新后需要重新领取。";
  }
  form.reset();
  setPasswordVisibility(false);
  setSignedIn(true, message);
  submit.disabled = true;
  if (window.JiangchengPass) {
    window.JiangchengPass.lockSubmit(() => { submit.disabled = false; });
    window.JiangchengPass.showIssued();
  } else {
    submit.disabled = false;
  }
  success.focus();
});

logout.addEventListener("click", () => {
  let message = "已退出。当前登录状态：未登录。";
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
    message = "已退出当前页面的演示登录。浏览器限制了会话存储。";
  }
  clearFeedback();
  setSignedIn(false, message);
  submit.disabled = true;
  if (window.JiangchengPass) {
    window.JiangchengPass.lockSubmit(() => { submit.disabled = false; });
    window.JiangchengPass.showForm();
  } else {
    submit.disabled = false;
  }
  account.focus();
});
