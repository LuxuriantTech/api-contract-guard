// Run from the project root after npm run build. Keep inputs and outputs for inspection.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { cases } from "../tests/fixtures/parcel-contracts.mjs";

// Missed findings and false positives are scored only on completed supported comparisons.
// Refused inputs are reported separately and any unexpected refusal fails the run.
const totals = { cases: cases.length, falsePositives: 0, missed: 0, refusals: 0,
  expectedRefusals: 0, unexpectedRefusals: 0, wrongRefusals: 0, mismatches: 0 };
for (const [id, before, after, label] of cases) {
  const root = mkdtempSync(join(tmpdir(), "parcel-" + id + "-"));
  for (const [name, doc] of Object.entries({before, after})) {
    writeFileSync(join(root, name + ".json"), JSON.stringify(doc));
  }
  const {status, stdout, stderr} = spawnSync(process.execPath, ["dist/main.js", "compare",
    "--root", root, "--baseline", "before.json", "--candidate", "after.json", "--out-dir", "result"],
    { encoding: "utf8", timeout: 10000 });
  if (![0, 2, 3].includes(status)) throw Error(id + ": process failed");
  const refuses = typeof label === "string";
  const expected = Array.isArray(label) ? [label] : [];
  const refused = status === 3;
  const actual = [];
  if (refuses) totals.expectedRefusals++;
  let ok;
  if (refused) {
    totals.refusals++;
    if (!refuses) totals.unexpectedRefusals++;
    ok = refuses && stderr === "ERROR " + label + "\n" && !stdout && !existsSync(join(root, "result", "report.json"))
      && !existsSync(join(root, "result", "report.html"));
  } else {
    const report = JSON.parse(stdout);
    const saved = JSON.parse(readFileSync(join(root, "result", "report.json"), "utf8"));
    for (const f of report.findings) actual.push([f.ruleId, f.pointer]);
    if (!refuses) {
      const match = expected.length && actual.some(f => isDeepStrictEqual(f, label)) ? 1 : 0;
      totals.falsePositives += actual.length - match;
      totals.missed += expected.length - match;
    }
    ok = !refuses && isDeepStrictEqual(actual, expected) && status === (expected.length ? 2 : 0)
      && !stderr && isDeepStrictEqual(report, saved) && existsSync(join(root, "result", "report.html"));
  }
  if (refuses && !ok) totals.wrongRefusals++;
  if (!ok) totals.mismatches++;
  console.log(JSON.stringify({id, label, status, actual, error: stderr.trim(), ok}));
}
console.log(JSON.stringify(totals));
if (totals.mismatches) process.exitCode = 1;
