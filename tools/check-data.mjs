import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(projectRoot, "js/data.js"), "utf8");
const window = {};
window.window = window;
vm.runInNewContext(source, { window }, { filename: "js/data.js" });
const entries = window.JIANGCHENG_DATA;

function normalize(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

export function visibleText(html) {
  const hiddenPattern = /<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>|<([a-z][a-z0-9]*)\b(?=[^>]*\bhidden\b)(?=[^>]*>)[^>]*>[\s\S]*?<\/\2>|<([a-z][a-z0-9]*)\b(?=[^>]*\baria-hidden=["']true["'])[^>]*>[\s\S]*?<\3>|<([a-z][a-z0-9]*)\b(?=[^>]*\bclass=["'][^"']*\bvisually-hidden\b)[^>]*>[\s\S]*?<\4>/gi;
  return normalize(html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(hiddenPattern, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">"));
}

function targetMarkup(html, anchor) {
  const opening = new RegExp(`<([a-z][a-z0-9]*)\\b[^>]*\\bid=["']${anchor}["'][^>]*>`, "i").exec(html);
  if (!opening) return "";
  const tag = opening[1];
  const matcher = new RegExp(`<\\/?${tag}\\b[^>]*>`, "gi");
  matcher.lastIndex = opening.index;
  let depth = 0;
  for (let match = matcher.exec(html); match; match = matcher.exec(html)) {
    if (match[0].startsWith("</")) depth -= 1;
    else if (!match[0].endsWith("/>")) depth += 1;
    if (depth === 0) return html.slice(opening.index, match.index + match[0].length);
  }
  return "";
}

export function validateEntries(indexEntries, documents) {
  const failures = [];
  const targets = new Set();

  for (const entry of indexEntries) {
    const label = `${entry.path}#${entry.anchor}`;
    if (targets.has(label)) failures.push(`索引目标重复：${label}`);
    targets.add(label);

    if (!/^[a-z-]+\.html$/.test(entry.path || "")) failures.push(`路径格式无效：${label}`);
    if (!/^[a-z0-9-]+$/.test(entry.anchor || "")) failures.push(`锚点格式无效：${label}`);
    if (!entry.title || !entry.summary || !Array.isArray(entry.keywords) || entry.keywords.length === 0) {
      failures.push(`标题、摘要或关键词缺失：${label}`);
    }
    if (!Array.isArray(entry.aliases)) failures.push(`别名缺失：${label}`);

    const html = documents.get(entry.path) || "";
    const anchorMatches = html.match(new RegExp(`id=["']${entry.anchor}["']`, "g")) || [];
    if (anchorMatches.length !== 1) failures.push(`锚点应唯一且存在：${label}`);

    const markup = targetMarkup(html, entry.anchor);
    const target = visibleText(markup);
    if (!target) {
      failures.push(`无法读取目标条目可见内容：${label}`);
      continue;
    }
    if (entry.title && !target.includes(normalize(entry.title))) failures.push(`标题漂移：${label}`);
    if (entry.summary && !target.includes(normalize(entry.summary))) failures.push(`摘要漂移：${label}`);
    const place = entry.path === "scenery.html" ? markup.match(/^<article\b[^>]*>/i)?.[0] ?? "" : "";
    const keywords = place.match(/\bdata-keywords="([^"]*)"/)?.[1].split(/\s+/) ?? [];
    const aliases = place.match(/\bdata-aliases="([^"]*)"/)?.[1].split("|") ?? [];
    for (const keyword of entry.keywords || []) {
      if (!target.includes(normalize(keyword)) && !keywords.includes(normalize(keyword))) failures.push(`关键词漂移：${label}，字段值“${keyword}”`);
    }
    for (const alias of entry.aliases || []) {
      if (!target.includes(normalize(alias)) && !aliases.includes(normalize(alias))) failures.push(`别名漂移：${label}，字段值“${alias}”`);
    }
  }
  return failures;
}

function readDocuments(indexEntries) {
  const documents = new Map();
  for (const entry of indexEntries) {
    if (documents.has(entry.path)) continue;
    const file = path.join(projectRoot, entry.path);
    documents.set(entry.path, fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
  }
  return documents;
}

export function main() {
  if (!Array.isArray(entries) || entries.length !== 16) {
    console.error(`索引条目数应为 16，实际为 ${Array.isArray(entries) ? entries.length : "非数组"}。`);
    return 1;
  }

  const documents = readDocuments(entries);
  const failures = validateEntries(entries, documents);
  for (const entry of entries) {
    if (!documents.get(entry.path)) failures.push(`页面不存在：${entry.path}`);
  }

  if (failures.length) {
    console.error("站内检索索引校验失败：");
    for (const failure of failures) console.error(`- ${failure}`);
    return 1;
  }

  console.log(`站内检索索引校验通过：${entries.length} 条，依据 HTML 可见内容与寻景卡片的搜索字段。`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
