import assert from "node:assert/strict";
import test from "node:test";
import { renderAcademicMorningShadowText } from "../src/academic/morning-shadow-text.js";

const generatedAtUnix = Math.floor(Date.parse("2026-09-05T05:30:00Z") / 1000);

function baseModel(overrides = {}) {
  return {
    generatedAtUnix,
    health: "healthy",
    academicHealth: "healthy",
    freshness: "fresh",
    freshnessPolicyId: "academic-v1",
    calendarHealth: "not_connected",
    calendarFreshness: null,
    manualHealth: "not_connected",
    manualCommitments: null,
    overallHealth: "degraded",
    sourceHealth: {
      moodle: {
        sourceId: "moodle",
        status: "refresh_unavailable",
        lastVerifiedAtUnix: generatedAtUnix - 360,
        ageSeconds: 360,
        limitations: ["current_refresh_unavailable"],
        absenceClaimAllowed: false,
      },
      gmail: {
        sourceId: "gmail",
        status: "not_connected",
        lastVerifiedAtUnix: null,
        ageSeconds: null,
        limitations: ["source_not_connected"],
        absenceClaimAllowed: false,
      },
      calendar: {
        sourceId: "calendar",
        status: "fresh_verified",
        lastVerifiedAtUnix: generatedAtUnix - 120,
        ageSeconds: 120,
        limitations: [],
        absenceClaimAllowed: false,
      },
      manual: {
        sourceId: "manual",
        status: "not_connected",
        lastVerifiedAtUnix: null,
        ageSeconds: null,
        limitations: ["source_not_connected"],
        absenceClaimAllowed: false,
      },
    },
    summary: { actionRequired: 0, overdue: 0, dueWithin24Hours: 0, undatedActions: 0 },
    schedule: null,
    referenceSchedule: null,
    nextActions: [],
    urgentItems: [],
    announcements: [],
    signals: {},
    sourceConflicts: [],
    limitations: [],
    ...overrides,
  };
}

test("renderer reports unavailable Moodle with last-verified age instead of an empty claim", () => {
  const text = renderAcademicMorningShadowText(baseModel(), { locale: "en-GB", timeZone: "Europe/Vilnius" });
  assert.match(text, /Sources: degraded/);
  assert.match(text, /Moodle: refresh_unavailable/);
  assert.match(text, /last verified/);
  assert.match(text, /age 6m/);
  assert.doesNotMatch(text, /Moodle.*verified_empty/i);
  assert.doesNotMatch(text, /Moodle.*nothing new/i);
});

test("renderer keeps disconnected Gmail distinct from verified empty", () => {
  const text = renderAcademicMorningShadowText(baseModel());
  assert.match(text, /Gmail: not_connected/);
  assert.doesNotMatch(text, /Gmail.*verified_empty/i);
});

test("source-health presentation does not expose internal coverage or identity fields", () => {
  const model = baseModel();
  model.sourceHealth.moodle.coverageClaim = "moodle_world_state_bounded_scopes";
  model.sourceHealth.moodle.opaqueAccount = "gmail.secret-account-like-id";
  model.sourceHealth.moodle.checkpoint = "internal-checkpoint";
  model.sourceHealth.moodle.dbPath = "C:/private/world-state.sqlite";
  const text = renderAcademicMorningShadowText(model);
  assert.equal(text.includes("moodle_world_state_bounded_scopes"), false);
  assert.equal(text.includes("gmail.secret-account-like-id"), false);
  assert.equal(text.includes("internal-checkpoint"), false);
  assert.equal(text.includes("world-state.sqlite"), false);
});

test("source-health limitation codes are summarized as counts rather than dumped", () => {
  const model = baseModel();
  model.sourceHealth.moodle.limitations = ["current_refresh_unavailable", "some_internal_code"];
  const text = renderAcademicMorningShadowText(model);
  assert.match(text, /Moodle: refresh_unavailable.*2 limitations/);
  assert.equal(text.includes("some_internal_code"), false);
});
