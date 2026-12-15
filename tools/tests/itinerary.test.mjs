import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { places, presets, clean, fromIds, move, total, durationText, exportText } from "../../js/itinerary.js";

test("路线模板仅使用站内目录，有序且无重复", () => {
  for (const preset of presets) {
    assert.equal(new Set(preset).size, preset.length);
    assert.ok(preset.every(id => Object.hasOwn(places, id)));
  }
  for (const [, , , , link] of Object.values(places)) {
    const [file, anchor] = link.split("#");
    assert.match(fs.readFileSync(new URL("../../" + file, import.meta.url), "utf8"), new RegExp('id="' + anchor + '"'));
  }
});

test("本地状态拒绝坏值、陌生地点与重复，只恢复合法停留", () => {
  assert.equal(clean({}), null);
  assert.deepEqual(clean([null, { id:"toString", minutes:60 }, { id:"tower",minutes:0 },
    { id:"tower", minutes:45 }, { id:"tower", minutes:60 }, { id:"lake", minutes:999 }]), [{ id:"tower",minutes:45 }]);
  assert.deepEqual(clean([]), []);
});

test("调整顺序不改变分钟数，边界不修改，文本不假冒导航", () => {
  const stops = fromIds(presets[0]);
  assert.equal(move(stops, 0, -1), stops);
  const revised = move(stops, 2, -1);
  assert.deepEqual(revised.map(({id}) => id), ["noodles", "bridge", "tower"]);
  assert.equal(total(stops), total(revised));
  assert.match(exportText(revised), /2\. 武汉长江大桥 · 停留 35 分钟/);
  assert.match(exportText(revised), /不含交通、排队/);
});


test("预计总时长采用易扫读的小时和分钟，不影响文本导出的分钟值", () => {
  assert.equal(durationText(55), "55 分钟");
  assert.equal(durationText(60), "1 小时");
  assert.equal(durationText(335), "5 小时 35 分");
  assert.match(exportText(fromIds(Object.keys(places))), /335 分钟/);
});
