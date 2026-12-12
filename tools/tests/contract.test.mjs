import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const pages = ["index.html", "scenery.html", "food.html", "culture.html", "login.html", "guide.html"];

test("六页保留离线、经典脚本与核心无障碍契约", () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(projectRoot, page), "utf8");
    assert.match(html, /<html lang="zh-CN"(?: class="[^"]*")?>/);
    assert.match(html, /class="skip-link" href="#main"/);
    assert.match(html, /<main id="main" tabindex="-1">/);
    assert.doesNotMatch(html, /<script[^>]+type="module"/);
    assert.doesNotMatch(html, /<script[^>]+src="https?:/);
    assert.doesNotMatch(html, /<link[^>]+href="https?:/);
  }
});

test("所有本地资源引用都实际存在", () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(projectRoot, page), "utf8");
    for (const match of html.matchAll(/(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)) {
      const target = match[1];
      if (/^(?:https?:|mailto:|data:)/.test(target)) continue;
      assert.ok(!target.includes("/originals/"), `${page} -> ${target} 仅供本地归档`);
      assert.ok(fs.existsSync(path.join(projectRoot, target)), `${page} -> ${target}`);
    }
  }
});

test("所有内容图片都声明固有尺寸", () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(projectRoot, page), "utf8");
    for (const match of html.matchAll(/<img\b[^>]*>/g)) {
      assert.match(match[0], /\bwidth="\d+"/, `${page}: ${match[0]}`);
      assert.match(match[0], /\bheight="\d+"/, `${page}: ${match[0]}`);
    }
  }
});

test("时段开关在脚本执行前预留稳定尺寸", () => {
  const css = fs.readFileSync(path.join(projectRoot, "css/site.css"), "utf8");
  assert.match(css, /\.tod-switch\s*\{[^}]*min-width:\s*13\.3rem/);
  assert.match(css, /\.tod-switch\s*\{[^}]*min-height:\s*2\.95rem/);
});
