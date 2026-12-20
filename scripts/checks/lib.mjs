// Shared helpers for the doc and repo checks run by `npm run check`.
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

/** Tracked files plus new files that are not ignored, relative to the repo root. */
export function repoFiles() {
  const out = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8" });
  return out.split("\0").filter((f) => f && existsSync(join(root, f)) && statSync(join(root, f)).isFile());
}

export const read = (file) => readFileSync(join(root, file), "utf8");
export const exists = (file) => existsSync(join(root, file));
export const rel = (abs) => relative(root, abs);

/** Markdown files the rules apply to: the docs hub and the root rule files. */
export function docFiles() {
  const top = new Set(["CLAUDE.md", "AGENTS.md", "CHANGELOG.md", "README.md"]);
  return repoFiles().filter((f) => f.endsWith(".md") && (f.startsWith("docs/") || top.has(f)));
}

/** Drops fenced code blocks but keeps line numbers. */
export function withoutFences(text) {
  let inFence = false;
  return text.split("\n").map((line) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return ""; }
    return inFence ? "" : line;
  });
}

export function report(name, errors, warnings = []) {
  for (const w of warnings) console.log(`  warn  ${w}`);
  for (const e of errors) console.log(`  FAIL  ${e}`);
  console.log(`${errors.length ? "FAIL" : "ok  "}  ${name}${errors.length ? ` (${errors.length})` : ""}${warnings.length ? `, ${warnings.length} warning(s)` : ""}`);
  return errors.length === 0;
}
