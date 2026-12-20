// Warns when code changed after the commit a doc says it was checked against. Never fails.
import { execFileSync } from "node:child_process";
import { docFiles, exists, read, report, root } from "./lib.mjs";

const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

export function run() {
  const warnings = [];
  let shallow = "false";
  try { shallow = git(["rev-parse", "--is-shallow-repository"]); } catch {}
  if (shallow === "true") return report("check-docs-freshness", [], ["shallow clone: freshness not checked"]);

  for (const file of docFiles()) {
    const text = read(file);
    const m = text.match(/Checked against code: (\d{4}-\d{2}-\d{2}) @ ([0-9a-f]{7,40})\b/);
    if (!m) continue;
    const [, , hash] = m;
    try { git(["cat-file", "-e", `${hash}^{commit}`]); } catch { warnings.push(`${file}: commit ${hash} not found`); continue; }
    const paths = [...new Set([...text.matchAll(/`((?:src|test|tests|reeve_runtime)\/[\w./-]+?)(?::\d+(?:-\d+)?)?`/g)].map((p) => p[1]))].filter(exists);
    if (!paths.length) continue;
    const changed = git(["log", "--format=%h", `${hash}..HEAD`, "--", ...paths]);
    if (changed) warnings.push(`${file}: code it describes changed after ${hash} (${changed.split("\n").length} commit(s)); re-check and update the date`);
  }
  return report("check-docs-freshness", [], warnings);
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(run() ? 0 : 1);
