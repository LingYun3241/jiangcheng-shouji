"use strict";
(() => {
  // 图上坐标是示意图百分比，不是经纬度。
  const places = {
    tower: ["黄鹤楼", 63, 55, 60, "scenery.html#place-tower"],
    bridge: ["武汉长江大桥", 52, 58, 35, "scenery.html#place-yangtze-bridge"],
    lake: ["东湖绿道", 83, 69, 90, "scenery.html#place-east-lake"],
    bund: ["汉口江滩", 58, 31, 45, "scenery.html#place-hankou-bund"],
    road: ["江汉路", 48, 29, 45, "scenery.html#place-jianghan-road"],
    noodles: ["热干面", 66, 66, 20, "food.html#recipe-noodles"],
    doupi: ["三鲜豆皮", 43, 34, 20, "food.html#recipe-doupi"],
    shaomai: ["油饼包烧麦", 39, 41, 20, "food.html#recipe-shaomai"]
  };
  // 锚点不动；印刷号牌分布在空白处，小屏也保留间距。
  const labels = { tower:[72,43], bridge:[49,65], lake:[90,75], bund:[67,22],
    road:[47,19], noodles:[67,81], doupi:[28,29], shaomai:[30,54] };
  const presets = [["noodles", "tower", "bridge"], ["doupi", "road", "bund"], ["noodles", "lake"]];
  const fromIds = ids => ids.map(id => ({ id, minutes: places[id][3] }));
  function clean(value) {
    if (!Array.isArray(value)) return null;
    const valid = new Map();
    for (const item of value) {
      if (item && Object.hasOwn(places, item.id) && !valid.has(item.id) &&
          Number.isInteger(item.minutes) && item.minutes >= 5 && item.minutes <= 240) {
        valid.set(item.id, { id: item.id, minutes: item.minutes });
      }
    }
    return [...valid.values()];
  }
  const notes = {
    tower: ["武昌 · 蛇山", "登楼看两岸", "从蛇山望出去，长江大桥把龟山与蛇山两端的城市连在一起。"],
    bridge: ["长江 · 武昌至汉阳", "沿江看桥", "在江边先看钢桁架，再留意上层公路与下层铁路。"],
    lake: ["武昌 · 东湖", "沿湖慢行", "湖中道把步道伸进水面，适合把步子放慢，看看两侧开阔的湖景。"],
    bund: ["汉口 · 长江岸", "江岸看渡轮", "沿江滩边走边看渡轮和对岸天际线，体会武汉与江水的距离。"],
    road: ["汉口 · 老城", "老街看骑楼", "逛街时抬头看看旧楼立面，街口与檐下是两种不同的城市风景。"],
    noodles: ["武昌 · 过早示意", "芝麻酱趁热拌", "先把芝麻酱和面拌匀，再尝萝卜丁的脆。图上仅标记过早主题，不指定店家。"],
    doupi: ["汉口 · 过早示意", "脆皮与糯米", "切开金黄外皮，里面是软糯的饭与咸香馅料；趁热最容易尝出层次。"],
    shaomai: ["汉口 · 过早示意", "油饼夹烧麦", "烧麦夹进刚炸的油饼里，一口同时咬到脆皮和胡椒味糯米。"]
  };
  function move(stops, index, direction) {
    const other = index + direction;
    if (other < 0 || other >= stops.length || index < 0 || index >= stops.length) return stops;
    const next = [...stops];
    [next[index], next[other]] = [next[other], next[index]];
    return next;
  }
  const total = stops => stops.reduce((sum, item) => sum + item.minutes, 0);
  const durationText = minutes => minutes < 60 ? `${minutes} 分钟` :
    `${Math.floor(minutes / 60)} 小时${minutes % 60 ? ` ${minutes % 60} 分` : ""}`;
  const exportText = stops => ["江城手记 · 武汉一日路线", "", ...stops.map((stop, i) =>
    `${i + 1}. ${places[stop.id][0]} · 停留 ${stop.minutes} 分钟`), "",
    `预计停留合计：${total(stops)} 分钟（不含交通、排队）`, "请以景点现场开放信息为准。"].join("\n");
  if (typeof module !== "undefined") module.exports = { places, presets, clean, fromIds, move, total, durationText, exportText };
  if (typeof document === "undefined") return;
  const section = document.querySelector("#daybook");
  if (!section) return;
  const get = name => section.querySelector(`[data-day-${name}]`);
  const list = get("list"), markers = get("map"), select = section.querySelector("select");
  const status = get("status"), download = get("download"), manual = get("export");
  const note = section.querySelector("#daybook-note");
  const noteCaption = note.parentElement;
  const desk = get("note-desk");
  const wide = window.matchMedia("(min-width: 881px)");
  function placeNote() {
    const shortRead = wide.matches && !editing && stops.length > 0 && stops.length <= 4;
    const target = shortRead ? desk : noteCaption;
    if (note.parentElement !== target) {
      if (shortRead) desk.append(note);
      else noteCaption.insertBefore(note, noteCaption.querySelector(".daybook-map-caution"));
    }
  }
  wide.addEventListener("change", placeNote);
  const key = "jiangcheng-daybook-v1";
  let stops = fromIds(presets[0]);
  let selected = "";
  let editing = false;
  let storageOK = true;
  try { stops = clean(JSON.parse(localStorage.getItem(key))) ?? stops; }
  catch { storageOK = false; }

  function inspect(id) {
    selected = id;
    list.querySelectorAll("[data-stop]").forEach(row => {
      const active = row.dataset.stop === id;
      row.classList.toggle("selected", active);
      row.querySelector("[data-day-inspect]").setAttribute("aria-pressed", String(active));
    });
    markers.querySelectorAll("button").forEach(marker => marker.setAttribute("aria-pressed", String(marker.dataset.id === id)));
    const index = stops.findIndex(stop => stop.id === id);
    const current = stops[index];
    const previous = stops[index - 1];
    const point = stop => [places[stop.id][1] * 8, places[stop.id][2] * 5].join(" ");
    section.querySelector(".daybook-leg").setAttribute("d", previous && current ? `M${point(previous)}L${point(current)}` : "");
    get("note-meta").textContent = current ? `第 ${String(index + 1).padStart(2, "0")} 站 / ${notes[id][0]}` : "地图注记 / FIELD NOTE";
    get("note-title").textContent = current ? places[id][0] : "由一站开始";
    get("note-copy").textContent = current ? notes[id][2] : "把感兴趣的地点排进路线；地图会标出每一站的次序。";
  }

  function setEditing(value) {
    editing = value;
    section.classList.toggle("is-editing", value);
    get("edit").hidden = !value;
    get("mode").setAttribute("aria-pressed", String(value));
    get("mode").textContent = value ? "完成编辑" : "编辑路线";
    if (!value && storageOK) status.textContent = "";
    placeNote();
  }
  get("mode").addEventListener("click", () => setEditing(!editing));

  function plot() {
    markers.replaceChildren();
    section.querySelector("polyline").setAttribute("points", stops.map(({ id }) =>
      `${places[id][1] * 8},${places[id][2] * 5}`).join(" "));
    const leaders = section.querySelector("[data-day-leaders]");
    leaders.replaceChildren();
    stops.forEach(({ id }, index) => {
      const [name, x, y] = places[id];
      const marker = document.createElement("button");
      marker.type = "button";
      marker.tabIndex = -1;
      const [left, top] = labels[id];
      marker.style.left = left + "%";
      marker.style.top = top + "%";
      const leader = document.createElementNS("http://www.w3.org/2000/svg", "path");
      leader.setAttribute("d", `M${x * 8} ${y * 5}L${left * 8} ${top * 5}`);
      leaders.append(leader);
      marker.dataset.id = id;
      marker.textContent = String(index + 1).padStart(2, "0");
      marker.title = name;
      marker.setAttribute("aria-label", `第 ${marker.textContent} 站：${name}`);
      marker.setAttribute("aria-pressed", String(id === selected));
      marker.addEventListener("click", () => {
        inspect(id);
        list.querySelector(`[data-stop="${id}"] [data-day-inspect]`)?.focus({ preventScroll: true });
      });
      markers.append(marker);
    });
  }

  function render() {
    const available = Object.entries(places).filter(([id]) => !stops.some(stop => stop.id === id));
    const previous = select.value;
    select.replaceChildren(...available.map(([id, entry]) => new Option(entry[0], id)));
    if (available.some(([id]) => previous === id)) select.value = previous;
    select.disabled = get("form").querySelector("button").disabled = !available.length;
    get("form").hidden = !available.length;
    get("capacity").hidden = !!available.length;
    section.querySelectorAll("[data-day-preset]").forEach(button => {
      const route = presets[Number(button.dataset.dayPreset)];
      button.setAttribute("aria-pressed", String(route.length === stops.length && route.every((id, i) => id === stops[i].id)));
    });
    list.innerHTML = stops.map(({ id, minutes }, i) => {
      const [name, , , , url] = places[id];
      return `<li data-stop="${id}" class="${id === selected ? "selected" : ""}">
        <button type="button" class="daybook-number" data-day-inspect aria-controls="daybook-note" aria-label="${String(i + 1).padStart(2, "0")} · 在地图上标出${name}">${String(i + 1).padStart(2, "0")}</button>
        <div class="daybook-stop"><a href="${url}">${name}</a><small>${notes[id][0]}<span aria-hidden="true"> / </span>${notes[id][1]}</small></div>
        <span class="daybook-duration" data-day-duration>${minutes}<small> 分钟</small></span>
        <label class="daybook-minute"><span class="visually-hidden">${name}停留分钟</span><input type="number" min="5" max="240" step="1" value="${minutes}"> 分钟</label>
        <div class="daybook-adjust"><button type="button" data-move="-1" aria-label="上移${name}" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" data-move="1" aria-label="下移${name}" ${i === stops.length - 1 ? "disabled" : ""}>↓</button>
        <button type="button" data-remove aria-label="移除${name}">×</button></div></li>`;
    }).join("");
    plot();
    placeNote();
    inspect(stops.some(stop => stop.id === selected) ? selected : stops[0]?.id);
    updateSummary();
  }

  function updateSummary() {
    get("total").textContent = stops.length ? `${stops.length} 站 · 预计停留 ${durationText(total(stops))}` : "尚无停靠点，可从上方加入。";
    get("estimate").hidden = !stops.length;
    get("copy").disabled = !stops.length;
    download.hidden = !stops.length;
    download.href = "data:text/plain;charset=utf-8," + encodeURIComponent("\ufeff" + exportText(stops));
  }

  function save(message, redraw = true) {
    try { localStorage.setItem(key, JSON.stringify(stops)); storageOK = true; }
    catch { storageOK = false; }
    manual.hidden = true;
    if (redraw) render(); else updateSummary();
    status.textContent = storageOK ? message : `${message} 浏览器未允许保存，请下载留存。`;
  }

  get("form").addEventListener("submit", event => {
    event.preventDefault();
    const id = select.value;
    if (!Object.hasOwn(places, id) || stops.some(stop => stop.id === id)) return;
    stops.push(...fromIds([id]));
    selected = id;
    save(`已加入${places[id][0]}。`);
    list.querySelector(`[data-stop="${id}"] a`)?.focus();
  });
  section.querySelectorAll("[data-day-preset]").forEach(button => button.addEventListener("click", () => {
    if (!confirm("用这个模板替换当前路线？")) return;
    stops = fromIds(presets[Number(button.dataset.dayPreset)]);
    selected = "";
    save(`已加载「${button.textContent}」。`);
  }));
  list.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const id = button.closest("[data-stop]").dataset.stop;
    const index = stops.findIndex(stop => stop.id === id);
    if (button.hasAttribute("data-day-inspect")) { inspect(id); return; }
    if (button.hasAttribute("data-remove")) {
      stops.splice(index, 1);
      selected = "";
      save(`已移除${places[id][0]}。`);
      (list.children[Math.min(index, stops.length - 1)]?.querySelector("a") || select).focus();
    } else {
      stops = move(stops, index, Number(button.dataset.move));
      selected = id;
      save(`已移动${places[id][0]}。`);
      const row = list.querySelector(`[data-stop="${id}"]`);
      (row.querySelector(`[data-move="${button.dataset.move}"]:not(:disabled)`) || row.querySelector("a")).focus();
    }
  });
  list.addEventListener("change", event => {
    if (!event.target.matches("input")) return;
    const id = event.target.closest("[data-stop]").dataset.stop;
    const stop = stops.find(item => item.id === id);
    const newValue = event.target.valueAsNumber;
    if (!Number.isInteger(newValue) || newValue < 5 || newValue > 240) {
      event.target.value = stop.minutes;
      status.textContent = "停留请填写 5 至 240 的整数分钟。";
      return;
    }
    stop.minutes = newValue;
    event.target.closest("[data-stop]").querySelector("[data-day-duration]").firstChild.data = String(newValue);
    save("停留时间已更新。", false);
  });
  get("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(exportText(stops));
      status.textContent = "路线已复制。";
    } catch {
      manual.value = exportText(stops);
      manual.hidden = false;
      manual.focus();
      manual.select();
      status.textContent = "请手动复制下方文本。";
    }
  });
  render();
  const requested = new URLSearchParams(location.search).get("stop");
  if (Object.hasOwn(places, requested)) {
    setEditing(true);
    if (stops.some(stop => stop.id === requested)) {
      status.textContent = `${places[requested][0]}已在路线中。`;
    } else {
      select.value = requested;
      status.textContent = `已选好${places[requested][0]}，按「加入」确认。`;
    }
  }
  if (!stops.length) setEditing(true);
  section.hidden = false;
  if (location.hash === "#daybook") section.scrollIntoView();
})();
