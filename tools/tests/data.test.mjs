import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function readData() {
  const source = fs.readFileSync(path.join(projectRoot, "js/data.js"), "utf8");
  const window = {};
  window.window = window;
  vm.runInNewContext(source, { window }, { filename: "js/data.js" });
  return window.JIANGCHENG_DATA;
}

test("站内检索索引包含 16 个真实条目且路径、锚点唯一", () => {
  const data = readData();
  assert.equal(data.length, 16);
  assert.equal(new Set(data.map(entry => `${entry.path}#${entry.anchor}`)).size, 16);
  assert.deepEqual(
    Array.from(data, entry => entry.kind).sort(),
    ["place", "place", "place", "place", "place", "recipe", "recipe", "recipe", "source", "source", "source", "source", "source", "timeline", "timeline", "timeline"].sort()
  );
  for (const entry of data) {
    assert.ok(entry.title && entry.summary && entry.keywords.length > 0, entry.title);
    assert.match(entry.path, /^[a-z-]+\.html$/);
    assert.match(entry.anchor, /^[a-z0-9-]+$/);
  }
});

test("每个索引条目都指向当前 HTML 中唯一且可读的锚点", () => {
  const data = readData();
  const documents = new Map();
  for (const entry of data) {
    if (!documents.has(entry.path)) {
      documents.set(entry.path, fs.readFileSync(path.join(projectRoot, entry.path), "utf8"));
    }
    const html = documents.get(entry.path);
    const matches = html.match(new RegExp(`id=["']${entry.anchor}["']`, "g")) ?? [];
    assert.equal(matches.length, 1, `${entry.path}#${entry.anchor}`);
    assert.ok(html.includes(entry.title), `${entry.title} 应来自 HTML`);
  }
});
