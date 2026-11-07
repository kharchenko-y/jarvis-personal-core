// CI-R1 CX-7 (#132): static, offline gate for the timeout hierarchy of the
// scheduled branch (Task Scheduler -> wscript launch-headless.js ->
// powershell launch-contained.ps1 -> node worker). The launcher's worker
// timeout counts only from ResumeThread; the task's ExecutionTimeLimit (PT2M)
// counts from task start. This gate checks ARITHMETIC only: the default and
// the maximum environment override must each leave a fixed reserve inside the
// OS limit. The reserve is a policy number, not a measurement. Launch time
// before ResumeThread and teardown time after TerminateJobObject have not been
// measured, so passing this gate does not show which mechanism ends a hung
// worker first. That needs a separately authorized Windows measurement.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createScheduledAcquisitionWindowsTaskDefinition } from "../src/academic/scheduled-acquisition-windows-task.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = rel => fs.readFileSync(path.join(repoRoot, rel), "utf8");
const launcher = read("scripts/acq2b-windows/launch-contained.ps1");
const headless = read("scripts/acq2b-windows/launch-headless.js");
const manager = read("scripts/acq2b-windows/manage-synthetic-task.ps1");
const OS_LIMIT_MS = 120_000;
// Policy reserve for (launch before ResumeThread) + (teardown after
// TerminateJobObject). NOT derived from any measured duration.
const ARITHMETIC_RESERVE_MS = 30_000;
const CEILING_MS = OS_LIMIT_MS - ARITHMETIC_RESERVE_MS;

function budget() {
  const fallback = launcher.match(/^\$timeoutMs = ([0-9]+)$/m);
  const bounds = launcher.match(/if \(\$timeoutMs -lt ([0-9]+) -or \$timeoutMs -gt ([0-9]+)\) \{ throw 'acq2b_timeout_invalid' \}/);
  const hold = launcher.match(/\$fixedArgs = if \(\$proof\) \{ '' \} else \{ ' --mode due --hold-ms ([0-9]+)' \}/);
  assert.ok(fallback && bounds && hold, "launcher timeout source shape changed; re-derive this gate");
  return { fallback: Number(fallback[1]), min: Number(bounds[1]), max: Number(bounds[2]), hold: Number(hold[1]) };
}

test("CX-7: the OS execution limit is the same 120 s in the JS contract and the PowerShell manager", () => {
  const def = createScheduledAcquisitionWindowsTaskDefinition({
    repoRoot: process.platform === "win32" ? "C:\\jarvis" : "/jarvis", userId: "LOCAL\\SyntheticUser" });
  assert.equal(def.settings.executionTimeLimitSeconds * 1000, OS_LIMIT_MS);
  assert.match(manager, /-ExecutionTimeLimit \(New-TimeSpan -Minutes 2\)/);
  assert.match(manager, /if \(\$limit -ne 'PT2M' -and \$limit -ne '00:02:00'\) \{ throw 'acq2b_task_runtime_mismatch' \}/);
});

test("CX-7: the scheduled branch reaches the launcher with no arguments and an inherited environment", () => {
  // Arguments are refused, the command line is fixed, and no environment is
  // set: an ACQ2B_SYNTH_TIMEOUT_MS of the task's process environment applies.
  assert.match(headless, /if \(WScript\.Arguments\.length !== 0\) WScript\.Quit\(87\);/);
  assert.match(headless, /'" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' \+ script \+ '"'/);
  assert.doesNotMatch(headless, /\.Environment\(|ExpandEnvironmentStrings\("%ACQ2B/);
});

// The WHOLE override block (default, read, format check, conversion, bounds)
// must run before the Job exists, and nothing after it may read the override
// or reassign the budget. Comment lines are ignored.
const OVERRIDE_BLOCK = new RegExp([
  "^\\$timeoutMs = [0-9]+",
  "if \\(\\$env:ACQ2B_SYNTH_TIMEOUT_MS\\) \\{",
  "    if \\(\\$env:ACQ2B_SYNTH_TIMEOUT_MS -notmatch '\\^\\[0-9\\]\\{1,6\\}\\$'\\) \\{ throw 'acq2b_timeout_invalid' \\}",
  "    \\$timeoutMs = \\[int\\]\\$env:ACQ2B_SYNTH_TIMEOUT_MS",
  "    if \\(\\$timeoutMs -lt [0-9]+ -or \\$timeoutMs -gt [0-9]+\\) \\{ throw 'acq2b_timeout_invalid' \\}",
  "\\}$"].join("\\r?\\n"), "gm");
const JOB_CREATE = "$job = [JarvisAcq2bJob]::CreateJobObjectW(";

test("CX-7: the whole override read/validation block precedes Job creation", () => {
  const code = launcher.split(/\r?\n/).map(line => line.trim().startsWith("#") ? "" : line).join("\n");
  const blocks = [...code.matchAll(OVERRIDE_BLOCK)];
  assert.equal(blocks.length, 1, "exactly one complete, contiguous override block");
  const start = blocks[0].index, end = start + blocks[0][0].length;
  assert.equal(code.split("::CreateJobObjectW(").length - 1, 1, "exactly one Job creation");
  const job = code.indexOf(JOB_CREATE);
  assert.ok(job > end, "override block ends before CreateJobObjectW");
  assert.ok(job < code.indexOf("::CreateProcessW($node"), "Job exists before the child");
  for (const m of code.matchAll(/ACQ2B_SYNTH_TIMEOUT_MS/g)) {
    assert.ok(m.index > start && m.index < end, "override read only inside the block");
  }
  for (const m of code.matchAll(/\$timeoutMs\s*=/g)) {
    assert.ok(m.index >= start && m.index < end, "budget assigned only inside the block");
  }
  const later = [...code.slice(end).matchAll(/[^\n]*\$timeoutMs[^\n]*/g)].map(m => m[0].trim());
  assert.deepEqual(later, ["$wait = [JarvisAcq2bJob]::WaitForSingleObject($process, [uint32]$timeoutMs)"],
    "after validation the budget is only passed to the wait");
});

test("CX-7: scheduled-branch DEFAULT worker timeout leaves the arithmetic reserve inside the OS limit", () => {
  const { fallback, hold } = budget();
  assert.ok(fallback <= CEILING_MS, `default ${fallback} ms > ${CEILING_MS} ms (OS ${OS_LIMIT_MS} - reserve ${ARITHMETIC_RESERVE_MS})`);
  assert.ok(fallback >= hold + 10_000, "the fixed scheduled hold still fits inside the default");
});

test("CX-7: scheduled-branch MAXIMUM override leaves the arithmetic reserve inside the OS limit", () => {
  const { fallback, min, max } = budget();
  assert.ok(max <= CEILING_MS, `maximum override ${max} ms > ${CEILING_MS} ms (OS ${OS_LIMIT_MS} - reserve ${ARITHMETIC_RESERVE_MS})`);
  assert.ok(min >= 1000 && min <= fallback && fallback <= max, "bounds remain ordered");
  assert.match(launcher, /if \(\$env:ACQ2B_SYNTH_TIMEOUT_MS -notmatch '\^\[0-9\]\{1,6\}\$'\) \{ throw 'acq2b_timeout_invalid' \}/);
});

test("CX-7: launcher wording claims neither a termination order nor a measured launch time", () => {
  const comments = launcher.split(/\r?\n/).filter(line => line.trim().startsWith("#")).join("\n");
  assert.doesNotMatch(comments, /always (?:be )?ended|never by Task Scheduler|guarantee[sd]? .*(?:TerminateJobObject|Task Scheduler)/i,
    "the arithmetic reserve does not establish which mechanism ends a hung worker first");
  assert.doesNotMatch(comments, /#17[0-9]|PR ?#?17[0-9]|1[0-8] ?- ?1[0-8] ?s|measured (?:launch|start)/i,
    "no launch duration is attributed to a hosted run");
});
