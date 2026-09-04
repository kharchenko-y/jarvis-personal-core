import assert from "node:assert/strict";
import test from "node:test";
import { READ_ONLY_FUNCTIONS } from "../src/moodle-client.js";
import { getMoodleSurfaceAudit, MOODLE_SURFACE_AUDITS } from "../src/surface-audit.js";

test("forum reply API is rejected because provider read can mutate unread state", () => {
  const audit = getMoodleSurfaceAudit("forum_replies");
  assert.equal(audit.providerDeclaredType, "read");
  assert.equal(audit.status, "rejected_semantic_write_risk");
  assert.equal(audit.functions.includes("mod_forum_get_discussion_posts"), true);
  assert.equal(READ_ONLY_FUNCTIONS.has("mod_forum_get_discussion_posts"), false);
  assert.match(audit.note, /mark returned posts as read/i);
});

test("first course-content wave is audited safe before entering the connector allowlist", () => {
  for (const id of ["resource_files", "pages", "urls", "labels", "books"]) {
    const audit = getMoodleSurfaceAudit(id);
    assert.equal(audit.status, "audited_safe_read", id);
    assert.equal(audit.providerDeclaredType, "read", id);
    assert.equal(audit.functions.length, 1, id);
    assert.equal(audit.reviewedAgainst.includes("Moodle 5.2 stable"), true, id);
    assert.equal(READ_ONLY_FUNCTIONS.has(audit.functions[0]), true, id);
  }
});

test("calendar alternatives remain pending implementation review and blocked", () => {
  for (const id of ["calendar_action_events", "calendar_upcoming_view"]) {
    const audit = getMoodleSurfaceAudit(id);
    assert.equal(audit.status, "provider_declared_read_pending_review", id);
    assert.equal(audit.providerDeclaredType, "read", id);
    for (const functionName of audit.functions) assert.equal(READ_ONLY_FUNCTIONS.has(functionName), false);
  }
});

test("unknown surface remains explicitly not audited", () => {
  const audit = getMoodleSurfaceAudit("lessons");
  assert.equal(audit.status, "not_audited");
  assert.equal(audit.providerDeclaredType, null);
  assert.deepEqual(audit.functions, []);
});

test("audit registry ids are unique and every recorded function is syntactically bounded", () => {
  const ids = Object.keys(MOODLE_SURFACE_AUDITS);
  assert.equal(new Set(ids).size, ids.length);
  for (const audit of Object.values(MOODLE_SURFACE_AUDITS)) {
    for (const functionName of audit.functions) {
      assert.match(functionName, /^[a-z][a-z0-9_]{2,127}$/);
    }
  }
});
