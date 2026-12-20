// Docs links, code references, private links and em dashes.
// The module card coverage check of the hub repo is not ported: module cards live only in the hub.
import { dirname, join, normalize } from "node:path";
import { docFiles, exists, read, report, withoutFences } from "./lib.mjs";

export function run() {
  const errors = [];
  const lineCount = new Map();
  const lines = (f) => { if (!lineCount.has(f)) lineCount.set(f, read(f).split("\n").length); return lineCount.get(f); };

  for (const file of docFiles()) {
    const text = withoutFences(read(file));
    text.forEach((line, i) => {
      const at = `${file}:${i + 1}`;
      // Relative links must point at a file in this repo.
      for (const m of line.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        const target = m[1].replace(/^<|>$/g, "");
        if (/^(https?:|mailto:|#)/.test(target)) continue;
        if (/^obsidian:|^\/Users\/|^~\//.test(target)) { errors.push(`${at} links outside the repo (${target})`); continue; }
        const path = normalize(join(dirname(file), target.split("#")[0]));
        if (path.startsWith("..")) { errors.push(`${at} link leaves the repo (${target})`); continue; }
        if (!exists(path)) errors.push(`${at} broken link ${target}`);
      }
      if (/obsidian:\/\/|\/Users\//.test(line)) errors.push(`${at} private or machine path in docs`);
      // `path:line` references must exist and be in range. Paths of other repos are skipped.
      for (const m of line.matchAll(/`([\w./-]+\.\w+):(\d+)(?:-(\d+))?`/g)) {
        const [, path, a, b] = m;
        if (!exists(path)) {
          if (/^(src|test|tests|reeve_runtime|scripts|docs)\//.test(path)) errors.push(`${at} code ref to missing file ${path}`);
          continue;
        }
        const max = lines(path);
        if (Number(a) < 1 || Number(a) > max || (b && Number(b) > max)) errors.push(`${at} ${path}:${a}${b ? `-${b}` : ""} is past the end (${max} lines)`);
      }
      // Em dash: allowed only as an empty table cell.
      if (line.includes("\u2014")) {
        const stripped = line.replace(/\|\s*\u2014\s*(?=\|)/g, "|");
        if (stripped.includes("\u2014")) errors.push(`${at} em dash in prose`);
      }
    });
  }

  return report("check-docs", errors);
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(run() ? 0 : 1);
