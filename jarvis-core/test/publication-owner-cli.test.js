// #181 owner CLI: enable / status / revoke / reset / clear-staging on a temp publication root.
// Offline; synthetic accounts; no World State.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { computeBindingSetId, publicationBindingFromConfig } from "../src/mcp/academic-refresh-config.js";

const CLI = fileURLToPath(new URL("../src/cli/publication-owner.js", import.meta.url));
const GMAIL = `gmail.${"a".repeat(24)}`;

function cli(args, env = {}) {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
      JARVIS_OPERATION_MODE: "halt", JARVIS_ALLOW_NETWORK: "false", ...env },
  });
  return { code: result.status, out: JSON.parse(result.stdout || "{}"), stderr: result.stderr };
}

function root(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "jarvis-pub-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const published = path.join(dir, "published");
  fs.mkdirSync(published);
  return published;
}

const ENABLE = ["--moodle-account", "emokymai.vu.lt", "--calendar-mode", "bound", "--calendar-account", "primary-calendar",
  "--gmail-mode", "bound", "--gmail-account", GMAIL];

test("#181 owner CLI: enable prints the MCP bindingSetId; status, revoke and reset behave as the contract says", (t) => {
  const published = root(t);
  const enabled = cli(["enable", "--root", published, ...ENABLE]);
  assert.equal(enabled.code, 0, JSON.stringify(enabled.out));
  const mcp = computeBindingSetId(publicationBindingFromConfig({
    moodleAccount: "emokymai.vu.lt", calendarMode: "bound", calendarAccount: "primary-calendar", gmailMode: "bound", gmailAccount: GMAIL,
  }));
  assert.equal(enabled.out.bindingSetId, mcp, "the same bindingSetId the MCP computes");
  assert.equal(enabled.out.state, "enabled");
  assert.equal(enabled.out.generation, null);
  assert.deepEqual(enabled.out.boundSources, ["moodle", "calendar", "gmail"]);
  assert.equal(enabled.out.restrictions.gmail.reason, "publication_reset");

  const status = cli(["status", "--root", published]);
  assert.equal(status.code, 0);
  assert.equal(status.out.epoch, 1);
  assert.equal(JSON.stringify(status.out).includes("emokymai"), false, "status prints no account values");

  assert.equal(cli(["revoke", "--root", published]).out.state, "revoked");
  const reset = cli(["reset", "--root", published]);
  assert.equal(reset.code, 2);
  assert.equal(reset.out.code, "publication_revoked", "reset never re-enables");
  const again = cli(["enable", "--root", published, ...ENABLE]);
  assert.equal(again.out.state, "enabled");
  assert.equal(again.out.epoch, 2);
});

test("#181 owner CLI: invalid bindings, usage errors and network mode are refused", (t) => {
  const published = root(t);
  const badGmail = cli(["enable", "--root", published, "--moodle-account", "emokymai.vu.lt", "--calendar-mode", "disabled",
    "--gmail-mode", "bound", "--gmail-account", "someone@example.com"]);
  assert.equal(badGmail.code, 2);
  assert.equal(badGmail.out.code, "publication_binding_invalid");
  assert.equal(cli(["enable", "--root", published, "--moodle-account", "emokymai.vu.lt", "--calendar-mode", "disabled",
    "--calendar-account", "x", "--gmail-mode", "disabled"]).out.code, "publication_binding_invalid");
  assert.equal(cli(["status", "--root", "relative"]).code, 64);
  assert.equal(cli(["bogus", "--root", published]).code, 64);
  assert.equal(cli(["clear-staging", "--root", published]).code, 64, "needs --publishers-stopped");
  assert.equal(cli(["status", "--root", published]).out.code, "publication_not_enabled");
  assert.equal(cli(["status", "--root", published], { JARVIS_ALLOW_NETWORK: "true" }).code, 2);
  assert.deepEqual(fs.readdirSync(published), [], "refusals wrote nothing");
});

test("#181 owner CLI: clear-staging requires revoked publication", (t) => {
  const published = root(t);
  assert.equal(cli(["enable", "--root", published, ...ENABLE]).code, 0);
  const refused = cli(["clear-staging", "--root", published, "--publishers-stopped"]);
  assert.equal(refused.out.code, "publication_staging_cleanup_requires_revoked");
  cli(["revoke", "--root", published]);
  const cleared = cli(["clear-staging", "--root", published, "--publishers-stopped"]);
  assert.equal(cleared.code, 0);
  assert.equal(cleared.out.removed, 0);
});
