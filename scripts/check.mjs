// `npm run check`: every repo check in one go. Exit 1 if any check fails.
import { run as docs } from "./checks/check-docs.mjs";
import { run as freshness } from "./checks/check-docs-freshness.mjs";
import { run as secrets } from "./checks/check-secrets.mjs";

const results = [docs(), freshness(), secrets()];
const failed = results.filter((ok) => !ok).length;
console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
