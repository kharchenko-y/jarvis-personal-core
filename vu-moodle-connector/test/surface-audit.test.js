import assert from "node:assert/strict";
import test from "node:test";
import { READ_ONLY_FUNCTIONS } from "../src/moodle-client.js";
import { getMoodleSurfaceAudit, MOODLE_SURFACE_AUDITS } from "../src/surface-audit.js";

test("provider-declared reads with semantic writes remain rejected and blocked", () => {
  const forum = getMoodleSurfaceAudit("forum_replies");
  assert.equal(forum.providerDeclaredType, "read");
  assert.equal(forum.status, "rejected_semantic_write_risk");
  assert.equal(forum.functions.includes("mod_forum_get_discussion_posts"), true);
  assert.equal(READ_ONLY_FUNCTIONS.has("mod_forum_get_discussion_posts"), false);
  assert.match(forum.note, /mark returned posts as read/i);

  const wiki = getMoodleSurfaceAudit("wikis");
  assert.equal(wiki.providerDeclaredType, "read");
  assert.equal(wiki.status, "rejected_semantic_write_risk");
  assert.match(wiki.note, /wiki_refresh_cachedcontent/i);
  for (const functionName of wiki.functions) assert.equal(READ_ONLY_FUNCTIONS.has(functionName), false, functionName);
});

test("first course-content wave is audited safe and already connector-authorized", () => {
  for (const id of ["resource_files", "pages", "urls", "labels", "books"]) {
    const audit = getMoodleSurfaceAudit(id);
    assert.equal(audit.status, "audited_safe_read", id);
    assert.equal(audit.providerDeclaredType, "read", id);
    assert.equal(audit.functions.length, 1, id);
    assert.equal(audit.reviewedAgainst.includes("Moodle 5.2 stable"), true, id);
    assert.equal(READ_ONLY_FUNCTIONS.has(audit.functions[0]), true, id);
  }
});

test("newly audited remaining surfaces stay blocked until a separate authorization change", () => {
  for (const id of [
    "glossaries",
    "choices",
    "feedback_forms",
    "h5p_activities",
    "scorm_packages",
    "databases",
    "course_competencies",
  ]) {
    const audit = getMoodleSurfaceAudit(id);
    assert.equal(audit.status, "audited_safe_read", id);
    assert.equal(audit.providerDeclaredType, "read", id);
    assert.equal(audit.reviewedAgainst.includes("Moodle 5.2 stable"), true, id);
    for (const functionName of audit.functions) {
      assert.equal(READ_ONLY_FUNCTIONS.has(functionName), false, `${id}:${functionName}`);
    }
  }
});

test("parameter-constrained reads are explicit and remain blocked", () => {
  for (const id of ["lessons", "workshops"]) {
    const audit = getMoodleSurfaceAudit(id);
    assert.equal(audit.status, "audited_safe_read_with_parameter_contract", id);
    assert.equal(audit.providerDeclaredType, "read", id);
    for (const functionName of audit.functions) {
      assert.equal(READ_ONLY_FUNCTIONS.has(functionName), false, `${id}:${functionName}`);
    }
  }
  assert.match(getMoodleSurfaceAudit("lessons").note, /review=false/i);
  assert.match(getMoodleSurfaceAudit("workshops").note, /userid=0/i);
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
  const audit = getMoodleSurfaceAudit("future_surface");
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
