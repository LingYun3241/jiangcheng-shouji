"use strict";

const filters = document.querySelector("#scenery-filters");
const search = document.querySelector("#search");
const category = document.querySelector("#category");
const count = document.querySelector("#result-count");
const empty = document.querySelector("#no-results");
const places = [...document.querySelectorAll(".place")].map(element => ({
  element,
  category: element.dataset.category,
  text: [
    element.querySelector("h2").textContent,
    element.querySelector(".metadata").textContent,
    element.querySelector(".place-body > p:not(.metadata)").textContent,
    element.dataset.keywords
  ].join(" ").toLowerCase()
}));

function updatePlaces() {
  const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let visible = 0;
  for (const place of places) {
    const matchesCategory = !category.value || category.value === place.category;
    const matchesWords = words.every(word => place.text.includes(word));
    place.element.hidden = !(matchesCategory && matchesWords);
    if (!place.element.hidden) visible++;
  }
  empty.hidden = visible !== 0;
  count.textContent = "共 " + visible + " 处景点";
}

search.addEventListener("input", updatePlaces);
category.addEventListener("change", updatePlaces);
filters.addEventListener("submit", event => {
  event.preventDefault();
  updatePlaces();
});
filters.addEventListener("reset", () => {
  // 等原生表单完成重置，再读取控件值。
  requestAnimationFrame(() => {
    updatePlaces();
    search.focus();
  });
});
updatePlaces();