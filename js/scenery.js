"use strict";

(() => {
  function normalize(value) {
    return String(value || "").toLowerCase().trim().replace(/\s+/g, " ");
  }

  function tokenize(value) {
    return normalize(value).split(" ").filter(Boolean);
  }

  function indexPlace(element) {
    return {
      element,
      category: element.dataset.category,
      text: normalize([
        element.textContent,
        element.dataset.keywords,
        (element.dataset.aliases || "").replaceAll("|", " ")
      ].join(" "))
    };
  }

  function matchesPlace(place, words, selectedCategory) {
    const matchesCategory = !selectedCategory || selectedCategory === place.category;
    return matchesCategory && words.every(word => place.text.includes(word));
  }

  function createFlip(motion) {
    let handle = null;
    let active = [];
    return function animate(firstRects, visibleElements) {
      handle?.dispose();
      for (const element of active) element.style.transform = "";
      active = [];
      if (!motion || motion.reduced() || firstRects.size === 0) return;
      const moves = visibleElements
        .filter(element => firstRects.has(element))
        .map(element => {
          const first = firstRects.get(element);
          const last = element.getBoundingClientRect();
          return { element, x: first.left - last.left, y: first.top - last.top };
        })
        .filter(move => move.x !== 0 || move.y !== 0);
      if (moves.length === 0) return;
      active = moves.map(move => move.element);
      let elapsed = 0;
      const duration = 220;
      handle = motion.raf("scenery-flip", delta => {
        elapsed += delta;
        const progress = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        for (const move of moves) {
          move.element.style.transform = `translate(${(move.x * (1 - eased)).toFixed(2)}px, ${(move.y * (1 - eased)).toFixed(2)}px)`;
        }
        if (progress < 1) return;
        for (const move of moves) move.element.style.transform = "";
        handle.dispose();
        active = [];
        handle = null;
      });
    };
  }

  function animateElement(element, keyframes, options) {
    if (window.JiangchengMotion?.reduced() || typeof element.animate !== "function") return null;
    return element.animate(keyframes, options);
  }

  function commitLeaving(place, animation, generation, state) {
    if (state.generation !== generation || state.animations.get(place.element) !== animation) return;
    place.element.hidden = true;
    place.element.classList.remove("is-leaving");
    state.animations.delete(place.element);
  }

  function initializeDetails(place, motion) {
    const details = place.element.querySelector?.("details");
    const content = details?.querySelector(".details-content");
    const summary = details?.querySelector("summary");
    if (!details || !content || !summary) return;

    function setExpanded(expanded) {
      details.dataset.expanded = String(expanded);
      place.element.dataset.expanded = String(expanded);
    }

    function finish(expanded) {
      details.open = expanded;
      content.style.height = "";
      content.style.overflow = "";
      setExpanded(expanded);
    }

    let pending;
    setExpanded(details.open);
    details.addEventListener("toggle", () => setExpanded(details.open));
    summary.addEventListener("click", event => {
      if (motion?.reduced() || typeof content.animate !== "function") return;
      event.preventDefault();
      const expanding = pending ? !pending.expanding : !details.open;
      pending?.animation.cancel();
      if (expanding) details.open = true;
      const height = content.scrollHeight;
      content.style.overflow = "hidden";
      const animation = content.animate(
        [{ height: `${expanding ? 0 : height}px`, opacity: expanding ? 0 : 1 }, { height: `${expanding ? height : 0}px`, opacity: expanding ? 1 : 0 }],
        { duration: 220, easing: "ease-out" }
      );
      pending = { animation, expanding };
      function complete() {
        if (pending?.animation !== animation) return;
        pending = null;
        finish(expanding);
      }
      animation.finished.then(complete, complete);
    });
  }

  function initializeFactChart(container, places, selectCategory) {
    if (!container || typeof document.createElement !== "function") return;
    const list = document.createElement("div");
    list.className = "fact-chart-list";
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "按类别查看全部景点");
    for (const category of [...new Set(places.map(place => place.category))]) {
      const matchingPlaces = places.filter(place => place.category === category);
      const count = matchingPlaces.length;
      const titles = matchingPlaces.map(place => place.element.querySelector?.("h2")?.textContent?.trim() || "").filter(Boolean);
      const item = document.createElement("button");
      item.type = "button";
      item.className = "fact-chart-item";
      item.dataset.factCategory = category;
      item.dataset.factCount = String(count);
      const label = document.createElement("span");
      label.className = "fact-chart-value";
      label.textContent = `${category} · ${count}`;
      const detail = document.createElement("span");
      detail.className = "fact-chart-detail";
      detail.textContent = titles.join("、");
      item.append(label, detail);
      item.addEventListener("click", () => selectCategory(category));
      list.append(item);
    }
    container.replaceChildren(list);
    container.hidden = false;
  }

  function initialize() {
    const filters = document.querySelector("#scenery-filters");
    const search = document.querySelector("#search");
    const category = document.querySelector("#category");
    const count = document.querySelector("#result-count");
    const empty = document.querySelector("#no-results");
    const places = [...document.querySelectorAll(".place")].map(indexPlace);
    if (!filters || !search || !category || !count || !empty || places.length === 0) return null;

    filters.hidden = false;
    const motion = window.JiangchengMotion;
    const map = window.JiangchengSceneryMap?.controller;
    const tower = document.querySelector('[data-model-slot="tower"]');
    const animate = createFlip(motion);
    const segments = [...document.querySelectorAll("[data-category-option]")];
    const state = { generation: 0, animations: new Map() };

    function updateSegments() {
      for (const segment of segments) {
        const selected = segment.dataset.categoryOption === category.value;
        segment.setAttribute("aria-checked", String(selected));
        segment.tabIndex = selected ? 0 : -1;
      }
    }

    function updatePlaces() {
      state.generation += 1;
      const generation = state.generation;
      const words = tokenize(search.value);
      const firstRects = new Map();
      if (!motion?.reduced()) {
        for (const place of places) {
          if (!place.element.hidden) firstRects.set(place.element, place.element.getBoundingClientRect());
        }
      }
      const visible = [];
      const leaving = [];
      for (const place of places) {
        const matches = matchesPlace(place, words, category.value);
        state.animations.get(place.element)?.cancel();
        state.animations.delete(place.element);
        place.element.classList.remove("is-leaving");
        if (matches) {
          const entering = place.element.hidden;
          place.element.hidden = false;
          place.element.classList.toggle("is-entering", entering);
          visible.push(place.element);
          if (!entering) continue;
          const animation = animateElement(place.element, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
          if (!animation) {
            place.element.classList.remove("is-entering");
            continue;
          }
          state.animations.set(place.element, animation);
          animation.finished.then(() => place.element.classList.remove("is-entering"), () => {});
          continue;
        }
        place.element.classList.remove("is-entering");
        if (place.element.hidden) continue;
        if (!motion || motion.reduced()) {
          place.element.hidden = true;
          continue;
        }
        place.element.classList.add("is-leaving");
        const animation = animateElement(place.element, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease-out" });
        if (!animation) {
          place.element.hidden = true;
          place.element.classList.remove("is-leaving");
          continue;
        }
        state.animations.set(place.element, animation);
        leaving.push(animation.finished.then(
          () => commitLeaving(place, animation, generation, state),
          () => commitLeaving(place, animation, generation, state)
        ));
      }
      const status = window.JiangchengStatus;
      if (status) {
        status.set(empty, {
          state: visible.length === 0 ? "empty" : "ready",
          title: "没有找到符合条件的景点",
          detail: "换一个关键词，或回到完整图鉴。"
        });
        empty.hidden = visible.length !== 0;
      } else {
        empty.hidden = visible.length !== 0;
      }
      const nextCount = "共 " + visible.length + " 处景点";
      if (count.textContent !== nextCount) {
        count.textContent = nextCount;
        animateElement(count, [{ opacity: 0, transform: "translateY(.35rem)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
      }
      count.dataset.count = String(visible.length);
      if (tower) {
        const focused = (words.length > 0 || Boolean(category.value)) && visible.some(element => element.id === "place-tower");
        tower.dataset.highlighted = String(focused);
        tower.dispatchEvent(new Event("jiangcheng:tower-filter"));
      }
      updateSegments();
      map?.setState(visible.map(element => element.id));
      if (leaving.length === 0) {
        animate(firstRects, visible);
        return;
      }
      Promise.allSettled(leaving).then(() => {
        if (state.generation === generation) animate(firstRects, visible);
      });
    }

    function afterReset() {
      updatePlaces();
      search.focus();
    }

    search.addEventListener("input", updatePlaces);
    category.addEventListener("change", updatePlaces);
    filters.addEventListener("submit", event => {
      event.preventDefault();
      updatePlaces();
    });
    filters.addEventListener("reset", () => {
      if (!motion) {
        window.requestAnimationFrame(afterReset);
        return;
      }
      let handle = null;
      handle = motion.raf("scenery-reset", () => {
        handle.dispose();
        afterReset();
      });
    });

    for (const segment of segments) {
      segment.addEventListener("click", () => {
        category.value = segment.dataset.categoryOption;
        updatePlaces();
      });
      segment.addEventListener("keydown", event => {
        const index = segments.indexOf(segment);
        const offsets = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
        let nextIndex = index;
        if (event.key in offsets) nextIndex = (index + offsets[event.key] + segments.length) % segments.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = segments.length - 1;
        else return;
        event.preventDefault();
        category.value = segments[nextIndex].dataset.categoryOption;
        segments[nextIndex].focus();
        updatePlaces();
      });
    }
    const segmentGroup = document.querySelector("[data-category-segments]");
    const categoryField = category.closest("[data-category-field]");
    if (segmentGroup && categoryField) {
      segmentGroup.hidden = false;
      categoryField.hidden = true;
    }

    for (const place of places) initializeDetails(place, motion);
    const index = document.querySelector(".place-index");
    if (index) index.hidden = false;
    initializeFactChart(document.querySelector("[data-fact-chart]"), places, selectedCategory => {
      search.value = "";
      if (index) index.open = false;
      category.value = selectedCategory;
      updatePlaces();
      segments.find(item => item.dataset.categoryOption === selectedCategory)?.focus();
    });

    function openLinkedPlace() {
      const linked = places.find(place => "#" + place.element.id === window.location.hash);
      if (!linked) return;
      if (linked.element.hidden) {
        search.value = "";
        category.value = "";
        updatePlaces();
      }
      linked.element.querySelector("details").open = true;
      linked.element.scrollIntoView({ block: "start" });
    }

    updatePlaces();
    openLinkedPlace();
    window.addEventListener("hashchange", openLinkedPlace);
    return { updatePlaces };
  }

  window.JiangchengScenery = { normalize, tokenize, indexPlace, matchesPlace, initializeFactChart, initialize };
  initialize();
})();
