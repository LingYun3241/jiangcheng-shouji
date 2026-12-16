import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argumentsList = process.argv.slice(2);
const asJson = argumentsList.includes("--json");
const pageArgument = argumentsList.includes("--page") ? argumentsList[argumentsList.indexOf("--page") + 1] : "";
const limits = {
  modelJsBytes: 80000,
  firstScreenJsBytes: 60000,
  carouselDesktopBytes: 900000,
  carouselMobileBytes: 450000,
  singleMediaBytes: 2500000,
  representativeVisitBytes: 2500000
};

function size(relativePath) {
  return fs.statSync(path.join(projectRoot, relativePath)).size;
}

function totalSize(files, missing) {
  return files.reduce((sum, file) => sum + (missing.includes(file) ? 0 : size(file)), 0);
}

function references(html, attribute) {
  const pattern = new RegExp(`\\s${attribute}="([^"#?]+)`, "g");
  return [...html.matchAll(pattern)].map(match => match[1]).filter(value => !/^(?:https?:|data:|mailto:)/.test(value));
}

function srcsetReferences(html) {
  const values = [...html.matchAll(/\s(?:data-)?srcset="([^"]+)"/g)].map(match => match[1]);
  return values.flatMap(value => value.split(",").map(item => item.trim().split(/\s+/)[0]));
}

function stylesheetAssets(file) {
  const localPath = path.join(projectRoot, file);
  if (!fs.existsSync(localPath)) return [];
  const css = fs.readFileSync(localPath, "utf8");
  return [...css.matchAll(/url\(\s*["']?([^"'\s)]+)/g)]
    .map(match => match[1])
    .filter(url => !/^(?:https?:|data:|#)/.test(url))
    .map(url => path.posix.normalize(path.posix.join(path.posix.dirname(file), url)));
}

function unique(values) {
  return [...new Set(values)];
}

function pageReport(relativePath) {
  const html = fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
  const scripts = unique(references(html, "src").filter(value => value.endsWith(".js")));
  const modelScripts = references(html, "data-model-src");
  const deferredScripts = modelScripts.length ? ["js/model-host.js", "js/model-gl.js", ...modelScripts] : [];
  const styles = unique(references(html, "href").filter(value => value.endsWith(".css")));
  const assets = unique([
    ...references(html, "src").filter(value => !value.endsWith(".js")),
    ...references(html, "data-src"),
    ...styles.flatMap(stylesheetAssets),
    ...["poster", "data-poster", "data-film-src", "data-webm"].flatMap(attr => references(html, attr)),
    ...references(html, "href").filter(value => /\.(?:svg|png|jpe?g|webp|avif|mp4|webm)$/.test(value)),
    ...srcsetReferences(html).filter(value => /\.(?:svg|png|jpe?g|webp|avif)$/.test(value))
  ]);
  const allReferences = [...scripts, ...deferredScripts, ...styles, ...assets];
  const missing = allReferences.filter(value => !fs.existsSync(path.join(projectRoot, value)));

  return {
    page: path.basename(relativePath, ".html"),
    firstScreenJsBytes: totalSize(scripts, missing),
    deferred3dBytes: totalSize(deferredScripts, missing),
    cssBytes: totalSize(styles, missing),
    localAssetBytes: totalSize(assets, missing),
    styles,
    scripts,
    deferredScripts,
    prototype3d: /data-model-(?:prototype|opt-in)/.test(html),
    assets,
    missing
  };
}

const pageFiles = pageArgument
  ? [path.relative(projectRoot, path.resolve(pageArgument))]
  : ["index.html", "scenery.html", "food.html", "culture.html", "login.html", "guide.html"];
const pages = {};
const failures = [];
for (const file of pageFiles) {
  const report = pageReport(file);
  if (report.deferred3dBytes > limits.modelJsBytes) failures.push(`3D JS 超限：${file}`);
  pages[report.page] = report;
  if (report.missing.length) failures.push(`缺失资源：${file} -> ${report.missing.join(", ")}`);
  if (report.firstScreenJsBytes > limits.firstScreenJsBytes) failures.push(`首屏 JS 超限：${file}`);
}

const carouselThemes = ["blue-hour", "bridge", "eastlake", "bund", "breakfast"];
const carouselFiles = variant => carouselThemes.map(theme => `assets/images/showcase/wuhan-${theme}-${variant}`);
const carouselProfiles = [
  ["desktop-dpr1", "1536.webp", limits.carouselDesktopBytes],
  ["desktop-dpr2", "1536.webp", limits.carouselDesktopBytes],
  ["mobile-dpr1", "760.webp", limits.carouselMobileBytes],
  ["mobile-dpr2", "1100.webp", limits.carouselMobileBytes],
  ["mobile-dpr3", "1100.webp", limits.carouselMobileBytes]
].map(([name, variant, limit]) => {
  const files = carouselFiles(variant);
  const bytes = files.reduce((total, file) => total + size(file), 0);
  return { name, limit, files, bytes };
});

const media = {
  nightBytes: size("assets/media/wuhan-city-night.mp4"),
  nightPosterBytes: size("assets/media/wuhan-city-night-poster.webp"),
  mp4Bytes: size("assets/media/wuhan-timelapse-480p.mp4"),
  webmBytes: size("assets/media/wuhan-timelapse-480p.webm"),
  posterBytes: size("assets/media/wuhan-timelapse-frame.jpg")
};
const carousel = {
  desktopBytes: Math.max(...carouselProfiles.filter(profile => profile.name.startsWith("desktop")).map(profile => profile.bytes)),
  mobileBytes: Math.max(...carouselProfiles.filter(profile => profile.name.startsWith("mobile")).map(profile => profile.bytes)),
  profiles: carouselProfiles
};
// 现代浏览器以桌面 AVIF 看完五幕，翻到拾忆并播放首部短片。共用文件只算一次。
// 旧浏览器的 WebP 替代按 carouselProfiles 另算，仍受原来的五幕总预算约束。
// 实际请求数取决于缓存、视口、图片格式与 WebGL；所有候选资源由 pageReport 另行核对。
const representativeVisit = unique([
  "index.html",
  "culture.html",
  ...["index", "culture"].flatMap(page => {
    const report = pages[page] || pageReport(`${page}.html`);
    return [...report.styles, ...report.scripts, ...(report.prototype3d ? [] : report.deferredScripts)]
      .filter(file => !report.missing.includes(file));
  }),
  ...carouselFiles("1536.avif"),
  "assets/fonts/jiangcheng-display.woff",
  "assets/illustrations/rivers-legible.svg",
  "assets/images/paper.svg",
  "assets/images/seal.svg",
  "assets/images/scenery/yellow-crane-tower-960w.webp",
  "assets/images/notes/doupi-stall.webp",
  "assets/images/culture/street-720w.avif",
  ...["street", "bund-day"].map(name => `assets/images/notes/${name}.avif`),
  "assets/illustrations/river-street-life.svg",
  "assets/images/culture/panorama-1600w.avif",
  "assets/images/culture/bridge-rail.avif",
  ...["breakfast", "ferry"].map(name => `assets/images/culture/${name}-720w.avif`),
  "assets/media/wuhan-city-night.mp4",
  "assets/media/wuhan-city-night-poster.webp"
]).map(file => ({ file, bytes: size(file) }));
const representativeVisitBytes = representativeVisit.reduce((total, file) => total + file.bytes, 0);
const report = { limits, pages, carousel, media, representativeVisit, representativeVisitBytes, failures };
// 只计自动加载的 3D，按需原型仍按独立模型预算检查。
report.exceptions = [];
for (const [name, bytes, limit, approved] of [
  ...["index", "guide"].filter(name => pages[name]).map(name => [
    name, pages[name].firstScreenJsBytes + (pages[name].prototype3d ? 0 : pages[name].deferred3dBytes), limits.firstScreenJsBytes,
    name === "index" ? 93492 : 68084
  ]),
  ["carousel.js", size("js/carousel.js"), 14000, 14000],
  ["media-player.js", size("js/media-player.js"), 10000, 12222]
]) {
  if (bytes > limit) report.exceptions.push({ name, bytes, limit, approved });
  if (bytes > approved) failures.push(`超过 Q-18 本版签认值：${name}`);
}

if (carousel.desktopBytes > limits.carouselDesktopBytes) failures.push("桌面轮播资源超限");
if (carousel.mobileBytes > limits.carouselMobileBytes) failures.push("移动轮播资源超限");
for (const profile of carouselProfiles) {
  if (profile.bytes > profile.limit) failures.push(`轮播资源超限：${profile.name}`);
}
if (media.nightBytes > limits.singleMediaBytes) failures.push("江城入夜 MP4 超限");
if (media.mp4Bytes > limits.singleMediaBytes) failures.push("MP4 超限");
if (media.webmBytes > limits.singleMediaBytes) failures.push("WebM 超限");
if (representativeVisitBytes > limits.representativeVisitBytes) failures.push("代表访问资源超限");

if (asJson) process.stdout.write(JSON.stringify(report, null, 2));
else {
  for (const page of Object.values(pages)) {
    console.log(`${page.page}: 首屏 JS ${page.firstScreenJsBytes} B, 延迟 3D ${page.deferred3dBytes} B, CSS ${page.cssBytes} B, 本地资源 ${page.localAssetBytes} B`);
  }
  console.log(`轮播：桌面 ${carousel.desktopBytes} B，移动 ${carousel.mobileBytes} B`);
  console.log(`媒体：江城入夜 ${media.nightBytes} B，纪实 MP4 ${media.mp4Bytes} B，WebM ${media.webmBytes} B`);
  console.log(`代表访问估算（首页 + 拾忆 + 首部影片）：${representativeVisitBytes} B`);
  for (const item of report.exceptions) console.log(`Q-18 本版偏差：${item.name} ${item.bytes} / ${item.limit} B`);
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
