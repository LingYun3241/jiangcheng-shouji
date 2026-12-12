"use strict";

(() => {
  const form = document.querySelector("[data-notebook-search]");
  if (!form) return;

  const input = document.querySelector("#notebook-query");
  const status = document.querySelector("#notebook-status");
  const results = document.querySelector("#notebook-results");
  const entries = Array.isArray(window.JIANGCHENG_DATA) ? window.JIANGCHENG_DATA : [];
  const kindLabels = {
    place: "景点",
    recipe: "过早",
    timeline: "时间线",
    source: "资料"
  };

  function normalize(value) {
    return value.toLocaleLowerCase("zh-CN").trim().replace(/\s+/g, " ");
  }

  function matches(entry, query) {
    if (!query) return true;
    const words = query.split(" ");
    const searchable = normalize([
      entry.title,
      entry.summary,
      entry.kind,
      ...(entry.keywords || []),
      ...(entry.aliases || [])
    ].join(" "));
    return words.every(word => searchable.includes(word));
  }

  function createResult(entry) {
    const item = document.createElement("li");
    item.className = "notebook-result";
    const link = document.createElement("a");
    link.href = `${entry.path}#${entry.anchor}`;
    link.textContent = `${entry.title} · ${kindLabels[entry.kind] || entry.kind}`;
    const summary = document.createElement("p");
    summary.textContent = entry.summary;
    item.append(link, summary);
    return item;
  }

  function render() {
    const query = normalize(input.value);
    if (!query) {
      results.replaceChildren();
      status.textContent = "站内检索，不是 AI 回答。输入关键词查找站内内容。";
      status.dataset.state = "empty";
      return;
    }
    const found = entries.filter(entry => matches(entry, query));
    results.replaceChildren(...found.map(createResult));
    const count = found.length;
    if (count === 0) {
      status.textContent = "没有找到站内手记。站内检索，不是 AI 回答；可尝试黄鹤楼、东湖、大桥、过早或趸船。";
      status.dataset.state = "empty";
      return;
    }
    status.textContent = `站内检索，不是 AI 回答。找到 ${count} 条站内内容。`;
    status.dataset.state = "ready";
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    render();
  });
  input.addEventListener("input", render);
  render();
})();
