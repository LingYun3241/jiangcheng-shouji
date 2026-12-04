"use strict";

const demoAccount = "wuhan-demo";
const demoPassword = "jiangcheng2026";
const sessionKey = "jiangcheng-demo-pass";
const form = document.querySelector("#login-form");
const account = document.querySelector("#account");
const password = document.querySelector("#password");
const toggle = document.querySelector("#toggle-password");
const feedback = document.querySelector("#login-feedback");
const issued = document.querySelector("#pass-issued");
const state = document.querySelector("#current-state");

function showState(signedIn, message) {
  form.hidden = signedIn;
  issued.hidden = !signedIn;
  state.hidden = signedIn && !message;
  state.textContent = message || "当前登录状态：未登录。";
}

function clearFeedback() {
  feedback.textContent = "";
  account.removeAttribute("aria-invalid");
  password.removeAttribute("aria-invalid");
}

function showError(message, fields) {
  feedback.textContent = message;
  for (const field of fields) field.setAttribute("aria-invalid", "true");
  fields[0].focus();
}

function setPasswordVisibility(visible) {
  password.type = visible ? "text" : "password";
  toggle.textContent = visible ? "隐藏密码" : "显示密码";
}

try {
  showState(sessionStorage.getItem(sessionKey) === "issued");
} catch {
  showState(false, "当前浏览器限制会话存储。仍可演示登录，刷新后需要重新登录。");
}

toggle.addEventListener("click", () => setPasswordVisibility(password.type === "password"));
form.addEventListener("input", clearFeedback);
form.addEventListener("submit", event => {
  event.preventDefault();
  clearFeedback();
  const name = account.value.trim();
  if (!name || !password.value) {
    const fields = [!name && account, !password.value && password].filter(Boolean);
    const message = fields.length === 2 ? "请输入账号和密码。" : (!name ? "请输入账号。" : "请输入密码。");
    return showError(message, fields);
  }
  if (name !== demoAccount || password.value !== demoPassword) {
    return showError("账号或密码不正确，请核对公开演示凭据。", [account, password]);
  }
  let message = "";
  try {
    sessionStorage.setItem(sessionKey, "issued");
  } catch {
    message = "浏览器限制了会话存储，刷新后需要重新领取。";
  }
  form.reset();
  setPasswordVisibility(false);
  showState(true, message);
  document.querySelector("#login-success").focus();
});

document.querySelector("#logout").addEventListener("click", () => {
  let message = "已退出。当前登录状态：未登录。";
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {
    message = "已退出当前页面的演示登录。浏览器限制了会话存储。";
  }
  clearFeedback();
  showState(false, message);
  account.focus();
});