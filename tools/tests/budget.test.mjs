import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("预算脚本输出逐页首屏 JS、轮播资源、媒体和发布包体积", () => {
  const result = spawnSync(process.execPath, ["tools/check-budget.mjs", "--json"], {
    cwd: projectRoot,
    encoding: "utf8"
  });
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(report.pages).sort(), ["culture", "food", "guide", "index", "login", "scenery"]);
  for (const page of Object.values(report.pages)) {
    assert.ok(page.firstScreenJsBytes <= 60000, `${page.page} 首屏 JS`);
    assert.ok(page.cssBytes > 0);
    assert.ok(page.localAssetBytes > 0);
  }
  assert.ok(report.carousel.desktopBytes <= 900000, "桌面五张轮播资源");
  assert.ok(report.carousel.mobileBytes <= 450000, "移动五张轮播资源");
  assert.deepEqual(report.carousel.profiles.map(profile => profile.name), [
    "desktop-dpr1",
    "desktop-dpr2",
    "mobile-dpr1",
    "mobile-dpr2",
    "mobile-dpr3"
  ]);
  assert.ok(report.carousel.profiles.every(profile => profile.bytes <= profile.limit));
  assert.ok(report.media.mp4Bytes <= 2500000, "单个 MP4");
  assert.ok(report.media.webmBytes <= 2500000, "单个 WebM");
  assert.ok(report.representativeVisitBytes <= 2500000, "首页与拾忆代表访问");
  assert.ok(report.representativeVisit.every(file => file.bytes > 0));
  assert.ok(report.representativeVisit.some(file => file.file === "culture.html"));
  assert.ok(report.representativeVisit.some(file => file.file === "js/media-player.js"));
  const visit = report.representativeVisit.map(item => item.file);
  assert.equal(new Set(visit).size, visit.length, "共享资源只算一次");
  assert.ok(visit.includes("css/editorial.css"));
  for (const stylesheet of ["showcase", "review-home", "review-culture"]) {
    assert.ok(visit.includes(`css/${stylesheet}.css`));
  }
  assert.ok(visit.includes("assets/fonts/jiangcheng-display.woff"));
  assert.ok(report.pages.login.assets.includes("assets/fonts/jiangcheng-display.woff"));
  assert.ok(report.pages.index.assets.includes("assets/images/showcase/wuhan-breakfast-1536.avif"));
  for (const file of ["assets/images/scenery/yellow-crane-tower-960w.webp", "assets/images/notes/doupi-stall.webp", "assets/images/culture/street-720w.avif"]) {
    assert.ok(visit.includes(file) && report.pages.index.assets.includes(file), file);
  }
  for (const photo of ["culture/bridge-rail", "notes/street", "notes/bund-day"]) {
    const file = `assets/images/${photo}.avif`;
    assert.ok(visit.includes(file) && report.pages.culture.assets.includes(file), file);
  }
  assert.ok(!visit.includes("js/scene-river.js"), "立体江景由读者主动展开，不属于默认访问");
  assert.ok(report.pages.index.deferredScripts.includes("js/scene-river.js"));
  assert.ok(report.pages.culture.assets.includes("assets/media/wuhan-timelapse-frame.jpg"));
  assert.equal(report.failures.length, 0);
});

test("预算脚本能对缺失资源返回非零退出码", () => {
  const temporary = path.join(projectRoot, "tools", "budget-missing.html");
  fs.writeFileSync(temporary, '<!doctype html><link rel="stylesheet" href="css/site.css"><img src="assets/missing.webp"><script src="js/missing.js"></script><link rel="stylesheet" href="css/missing.css"><video data-poster="assets/missing.jpg"></video>');
  try {
    const result = spawnSync(process.execPath, ["tools/check-budget.mjs", "--json", "--page", temporary], {
      cwd: projectRoot,
      encoding: "utf8"
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /缺失资源/);
    assert.deepEqual(JSON.parse(result.stdout).pages["budget-missing"].missing.sort(),
      ["assets/missing.jpg", "assets/missing.webp", "css/missing.css", "js/missing.js"]);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
});
