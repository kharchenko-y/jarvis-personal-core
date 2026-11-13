import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

// CI-R1: the hosted Task Scheduler lifecycle proofs are opt-in and live in their
// own non-blocking workflow. These checks keep that split explicit: the required
// gate never opts in, and the separate lane keeps the same offline boundary.

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), "utf8");

test("CI-R1: the required verification gate does not opt into hosted lifecycle proofs", () => {
  const verify = read(".github/workflows/verify.yml");
  assert.doesNotMatch(verify, /JARVIS_CI_WINDOWS_LIFECYCLE/);
});

test("CI-R1: the lifecycle lane opts in and keeps the offline, read-only boundary", () => {
  const lane = read(".github/workflows/windows-lifecycle.yml");
  assert.match(lane, /JARVIS_CI_WINDOWS_LIFECYCLE: "1"/);
  assert.match(lane, /JARVIS_OPERATION_MODE: halt/);
  assert.match(lane, /JARVIS_ALLOW_NETWORK: "false"/);
  assert.match(lane, /permissions:\s*\n\s*contents: read/);
  assert.match(lane, /persist-credentials: false/);
  assert.match(lane, /runs-on: windows-latest/);
  assert.doesNotMatch(lane, /pull_request|self-hosted|secrets\./);
});

test("CI-R1: hosted lifecycle proofs are gated on the explicit lane flag", () => {
  const source = read("jarvis-core/test/scheduled-acquisition-windows-lifecycle.test.js");
  assert.match(source, /process\.env\.JARVIS_CI_WINDOWS_LIFECYCLE !== "1"/);
  assert.doesNotMatch(source, /skip:process\.platform!=="win32"\|\|process\.env\.GITHUB_ACTIONS!=="true"\}/);
  assert.equal(source.match(/\{skip:hostedLifecycleSkip\(\)\}/g)?.length, 2);
});
