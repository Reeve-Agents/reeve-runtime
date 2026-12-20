// Blocks key-shaped strings and the names on a private blocklist.
// The blocklist holds only SHA-256 hashes of lowercase words, so the names never appear in the repo.
// Usage: node check-secrets.mjs            all repo files
//        node check-secrets.mjs --staged   staged content (pre-commit hook)
//        node check-secrets.mjs --file F   one file, e.g. a commit message (commit-msg hook)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { read, repoFiles, report, root } from "./lib.mjs";

const BLOCKED_WORD_HASHES = new Set([
  "c67deabd1a44c0e5722446de944e1775687355e0d4e312ffd47c0a3ae470e62c", // previous reference project (see CLAUDE.md, Hard rules)
]);

const KEY_PATTERNS = [
  [/\bsk_live_[0-9A-Za-z]{10,}/, "Stripe live key"],
  [/\b[sr]k_test_[0-9A-Za-z]{20,}/, "Stripe test key"],
  [/\bwhsec_[0-9A-Za-z]{20,}/, "Stripe webhook secret"],
  [/\bxnd_(?:production|development)_[0-9A-Za-z]{20,}/, "Xendit key"],
  [/\bsk-ant-[0-9A-Za-z_-]{20,}/, "Anthropic key"],
  [/\bsk-[A-Za-z0-9]{32,}/, "API key"],
  [/\bgh[pousr]_[0-9A-Za-z]{30,}/, "GitHub token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "AWS key"],
  [/-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/, "private key"],
  [/\beyJ[0-9A-Za-z_-]{20,}\.eyJ[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{20,}/, "JWT"],
  [/\b\d{8,10}:AA[0-9A-Za-z_-]{30,}\b/, "Telegram bot token"],
  [/(?:PRIVATE_KEY|SECRET|TOKEN|PASSWORD)\s*=\s*["']?(?:0x)?[0-9A-Za-z_\-/+]{24,}/, "secret assignment"],
];

// Placeholder keys that vendors publish in their own docs. They are not secrets.
const DOCUMENTED_EXAMPLES = new Set(["AKIAIOSFODNN7EXAMPLE"]);

const sha = (w) => createHash("sha256").update(w).digest("hex");

function words(text) {
  const out = new Set(text.toLowerCase().match(/[a-z]+/g) ?? []);
  for (const w of text.match(/[A-Z]?[a-z]+|[A-Z]+(?![a-z])/g) ?? []) out.add(w.toLowerCase());
  return out;
}

export function scan(name, text) {
  const errors = [];
  if (text.includes("\0")) return errors;
  for (const w of words(text)) if (BLOCKED_WORD_HASHES.has(sha(w))) { errors.push(`${name}: contains a blocked name (old project content belongs only in the private vault)`); break; }
  text.split("\n").forEach((line, i) => {
    for (const [re, label] of KEY_PATTERNS) {
      const m = line.match(re);
      if (m && !DOCUMENTED_EXAMPLES.has(m[0])) errors.push(`${name}:${i + 1} looks like a ${label}`);
    }
  });
  if (/(^|\/)\.env(\.|$)/.test(name) && !name.endsWith(".env.example")) errors.push(`${name}: env file must not be committed`);
  return errors;
}

export function run(argv = []) {
  const errors = [];
  if (argv[0] === "--file") {
    errors.push(...scan(argv[1], readFileSync(argv[1], "utf8")));
  } else if (argv[0] === "--staged") {
    const names = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
    for (const f of names) {
      errors.push(...scan(f, f), ...scan(f, execFileSync("git", ["show", `:${f}`], { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 })));
    }
  } else {
    for (const f of repoFiles()) {
      if (f === "scripts/checks/check-secrets.mjs") continue;
      errors.push(...scan(f, f));
      let text = "";
      try { text = read(f); } catch { continue; }
      if (text.length < 4 << 20) errors.push(...scan(f, text));
    }
  }
  return report("check-secrets", [...new Set(errors)]);
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(run(process.argv.slice(2)) ? 0 : 1);
