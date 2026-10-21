import assert from "node:assert/strict";
import test from "node:test";
import {
  SCHEDULED_ACQUISITION_UNIT_OUTCOME_CONTRACT_VERSION as VERSION,
  SCHEDULED_ACQUISITION_UNIT_DISPOSITIONS,
  SCHEDULED_ACQUISITION_UNIT_DISPATCH_STATES,
  SCHEDULED_ACQUISITION_UNIT_CONTACT_STATES,
  SCHEDULED_ACQUISITION_UNIT_PUBLICATION_STATES,
  SCHEDULED_ACQUISITION_CYCLE_STATES,
  SCHEDULED_ACQUISITION_UNIT_ERROR_CODES,
  ScheduledAcquisitionUnitOutcomeContractError,
  validateUntrustedScheduledAcquisitionUnitOutcomes as validate,
} from "../src/academic/scheduled-acquisition-unit-outcome-contract.js";
import { SCHEDULED_ACQUISITION_UNIT_ORDER } from "../src/academic/scheduled-acquisition-grant.js";

const A = Object.freeze({ replayDigest: "a".repeat(64), durableFingerprint: "b".repeat(64) });
const B = Object.freeze({ replayDigest: "c".repeat(64), durableFingerprint: "d".repeat(64) });
const REF = "sha256:" + "e".repeat(64);
const REF2 = "sha256:" + "f".repeat(64);
function completed(unitId = "calendar:grouped", override = {}) {
  return {
    unitId, disposition: "completed", dispatch: "dispatched",
    providerContact: "attempted", publication: "verified_published",
    errorCode: null, retryNotBeforeUnix: null, httpAttempts: 1, oauthAttempts: 0,
    evidenceRefs: [REF], initialStateBinding: A, finalStateBinding: B, ...override,
  };
}
function notExecuted(unitId = "gmail:health_receipts", override = {}) {
  return {
    unitId, disposition: "selected_not_executed", dispatch: "not_dispatched",
    providerContact: "unknown", publication: "unknown",
    errorCode: null, retryNotBeforeUnix: null, httpAttempts: null, oauthAttempts: null,
    evidenceRefs: [], initialStateBinding: A, finalStateBinding: null, ...override,
  };
}
function failure(unitId = "calendar:grouped", override = {}) {
  return {
    ...notExecuted(unitId), disposition: "failed", dispatch: "dispatched",
    providerContact: "attempted", publication: "not_published_attested",
    errorCode: "authentication_required", retryNotBeforeUnix: 1_800_000_120,
    httpAttempts: 1, oauthAttempts: 0, ...override,
  };
}
function run(units = [completed()], options = {}) {
  return {
    version: VERSION, runId: "acq2c.synthetic.run", runtimeEpoch: "epoch.synthetic",
    installationId: "installation.synthetic", databaseIdentity: "database.synthetic",
    grantRef: "sgrant." + "1".repeat(32),
    accounts: { moodle: "synthetic.moodle", calendar: "synthetic.calendar", gmail: "synthetic.gmail" },
    codeIdentity: "code.synthetic", configIdentity: "config.synthetic",
    policyIdentity: "scheduled-acquisition-policy-v1",
    candidatePlanDigest: "2".repeat(64), effectivePlanDigest: "3".repeat(64),
    initialStateBinding: A, finalStateBinding: B,
    cycleStatus: "completed",
    selectedUnits: units.map(u => u.unitId), units,
    ...options,
  };
}
const bad = (input) => assert.throws(() => validate(input),
  error => error instanceof ScheduledAcquisitionUnitOutcomeContractError &&
    error.code === "scheduled_acquisition_unit_outcome_invalid" &&
    !/secret|Bearer|@/.test(error.message));

test("exports closed finite versioned dimensions", () => {
  assert.equal(VERSION, "scheduled-acquisition-unit-outcome-contract-v1");
  for (const domain of [
    SCHEDULED_ACQUISITION_UNIT_DISPOSITIONS, SCHEDULED_ACQUISITION_UNIT_DISPATCH_STATES,
    SCHEDULED_ACQUISITION_UNIT_CONTACT_STATES, SCHEDULED_ACQUISITION_UNIT_PUBLICATION_STATES,
    SCHEDULED_ACQUISITION_CYCLE_STATES, SCHEDULED_ACQUISITION_UNIT_ERROR_CODES,
  ]) {
    assert.equal(Object.isFrozen(domain), true);
    assert.equal(new Set(domain).size, domain.length);
  }
});

test("all-success is deeply immutable, canonical, and never a trusted proof", () => {
  const source = run([completed("calendar:grouped"), completed("moodle:courses"),
    completed("moodle:capabilities")]);
  source.units[0].evidenceRefs = [REF2, REF];
  const value = validate(source);
  assert.deepEqual(value.selectedUnits,
    SCHEDULED_ACQUISITION_UNIT_ORDER.filter(id => source.selectedUnits.includes(id)));
  assert.deepEqual(value.units.map(u => u.unitId), value.selectedUnits);
  assert.deepEqual(value.units[2].evidenceRefs, [REF, REF2]);
  assert.equal(value.trust, "untrusted");
  assert.equal(value.authoritative, false);
  assert.equal(Object.hasOwn(value, "successorProof"), false);
  for (const nested of [value, value.accounts, value.units, value.units[0],
    value.units[0].evidenceRefs, value.units[0].initialStateBinding, value.initialStateBinding,
    value.finalStateBinding, value.selectedUnits]) assert.equal(Object.isFrozen(nested), true);
  assert.throws(() => value.units[0].evidenceRefs.push(REF2), TypeError);
  assert.throws(() => { value.accounts.moodle = "foreign"; }, TypeError);
  source.accounts.moodle = "changed.outside";
  assert.equal(value.accounts.moodle, "synthetic.moodle");
});

test("success -> authentication failure -> selected never executed stays distinct", () => {
  const units = [notExecuted("calendar:grouped"), failure("moodle:courses"),
    completed("moodle:capabilities")];
  const value = validate(run(units, { cycleStatus: "stopped", finalStateBinding: B }));
  assert.deepEqual(value.units.map(u => u.disposition),
    ["completed", "failed", "selected_not_executed"]);
  assert.equal(value.units[0].publication, "verified_published");
  assert.equal(value.units[1].errorCode, "authentication_required");
  assert.equal(value.units[2].errorCode, null);
  assert.equal(value.units[2].httpAttempts, null);
  assert.equal(value.cycleStatus, "stopped");
});

test("partial Moodle and grouped Calendar are independent units without fabricated sibling scopes", () => {
  const value = validate(run([completed("moodle:submissions"), completed("calendar:grouped")]));
  assert.deepEqual(value.selectedUnits, ["moodle:submissions", "calendar:grouped"]);
  assert.equal(value.units.length, 2);
  assert.equal(value.selectedUnits.includes("moodle:courses"), false);
  assert.equal(value.units[1].unitId, "calendar:grouped");
  // Pure validation is not dependency authorization or a claim that both
  // grouped Calendar component scopes were independently refreshed.
  assert.equal(value.authoritative, false);
});

test("per-unit initial state may evolve across a partial published successor", () => {
  const units = [completed("moodle:capabilities"), failure("moodle:courses", {
    initialStateBinding: B, providerContact: "zero_attested",
    httpAttempts: 0, oauthAttempts: 0, errorCode: "transient_failure",
  }), notExecuted("calendar:grouped", { initialStateBinding: B })];
  const result = validate(run(units, {
    cycleStatus: "stopped", finalStateBinding: null,
  }));
  assert.deepEqual(result.units[1].initialStateBinding, B);
  assert.deepEqual(result.units[2].initialStateBinding, B);
  assert.deepEqual(result.initialStateBinding, A);
  assert.equal(result.authoritative, false);
  // Only a future trusted producer can authenticate the A -> B chain.
});

test("failed before HTTP with explicitly claimed zero still remains untrusted", () => {
  const f = failure("calendar:grouped", {
    providerContact: "zero_attested", httpAttempts: 0, oauthAttempts: 0,
    errorCode: "transient_failure",
  });
  const out = validate(run([f], { cycleStatus: "stopped", finalStateBinding: null }));
  assert.equal(out.units[0].providerContact, "zero_attested");
  assert.equal(out.units[0].httpAttempts, 0);
  assert.equal(out.trust, "untrusted");
  bad(run([{ ...f, httpAttempts: null }], { cycleStatus: "stopped" }));
  bad(run([{ ...f, httpAttempts: 1 }], { cycleStatus: "stopped" }));
});

test("unknown counters remain unknown, do not imply zero or budget refund", () => {
  const value = validate(run([failure("calendar:grouped", {
    providerContact: "unknown", httpAttempts: null, oauthAttempts: null,
  })], { cycleStatus: "stopped", finalStateBinding: null }));
  assert.equal(value.units[0].httpAttempts, null);
  assert.equal(value.units[0].providerContact, "unknown");
  assert.equal(Object.hasOwn(value, "reservedBudget"), false);
  bad(run([failure("calendar:grouped", {
    providerContact: "unknown", httpAttempts: 1, oauthAttempts: null,
  })], { cycleStatus: "stopped" }));
});

test("response without verified publication is failure, not completed", () => {
  const f = failure("calendar:grouped", {
    errorCode: "publication_uncertain", publication: "unknown", finalStateBinding: null,
  });
  assert.equal(validate(run([f], { cycleStatus: "stopped" })).units[0].disposition, "failed");
  bad(run([completed("calendar:grouped", { publication: "unknown" })]));
  bad(run([completed("calendar:grouped", { evidenceRefs: [] })]));
  bad(run([completed("calendar:grouped", { finalStateBinding: A })]));
});

test("publication before journal confirmation may remain uncertain while earlier unit succeeds", () => {
  const units = [completed("moodle:capabilities"), notExecuted("gmail:health_receipts"),
    failure("calendar:grouped", {
      disposition: "uncertain", publication: "unknown",
      errorCode: "publication_uncertain", providerContact: "unknown",
      httpAttempts: null, oauthAttempts: null,
    })];
  const out = validate(run(units, { cycleStatus: "recovery_required", finalStateBinding: null }));
  assert.deepEqual(out.units.map(u => u.disposition),
    ["completed", "uncertain", "selected_not_executed"]);
  bad(run(units, { cycleStatus: "stopped" }));
  bad(run(units, { cycleStatus: "completed" }));
});

test("blocked before dispatch does not rewrite other completed units", () => {
  const blocked = notExecuted("gmail:health_receipts", {
    disposition: "blocked_pre_dispatch", errorCode: "grant_revoked",
    providerContact: "zero_attested", httpAttempts: 0, oauthAttempts: 0,
    publication: "not_published_attested",
  });
  const out = validate(run([completed("calendar:grouped"), blocked], {
    cycleStatus: "stopped", finalStateBinding: null,
  }));
  assert.equal(out.units[0].disposition, "completed");
  assert.equal(out.units[1].dispatch, "not_dispatched");
});

test("missing, duplicated, foreign, reordered selected/outcome units are refused", () => {
  bad(run([completed("foreign:unit")]));
  const original = run([completed("calendar:grouped"), completed("moodle:courses")]);
  bad({ ...original, selectedUnits: ["calendar:grouped", "calendar:grouped"] });
  bad({ ...original, selectedUnits: ["calendar:grouped"] });
  bad({ ...original, selectedUnits: ["moodle:courses", "gmail:health_receipts"] });
  bad({ ...original, units: [original.units[0], original.units[0]] });
  bad({ ...original, selectedUnits: [] });
  bad({ ...original, units: [] });
});

test("closed shape and identity / digest / binding validation fail closed", () => {
  const base = run();
  for (const obj of [null, [], new Date(), "", 5, { ...base, version: "v2" },
    { ...base, unapprovedProof: true },
    { ...base, runId: "Bearer private-token" },
    { ...base, runtimeEpoch: "" },
    { ...base, grantRef: "sgrant.foreign" },
    { ...base, installationId: "x".repeat(161) },
    { ...base, effectivePlanDigest: "not-a-digest" },
    { ...base, accounts: { ...base.accounts, password: "secret" } },
    { ...base, accounts: { ...base.accounts, gmail: "a@b" } },
    { ...base, initialStateBinding: { ...A, injected: true } },
    { ...base, units: [{ ...base.units[0], unexpected: "secret" }] },
    { ...base, units: [{ ...base.units[0], initialStateBinding: { ...A, replayDigest: "invalid" } }] },
  ]) bad(obj);
});

test("attempt/contact/publication independent contradictions are rejected", () => {
  const overrides = [
    { dispatch: "not_dispatched", httpAttempts: 1 },
    { dispatch: "not_dispatched", providerContact: "attempted" },
    { dispatch: "unknown", publication: "verified_published" },
    { providerContact: "zero_attested", httpAttempts: 0, oauthAttempts: 0 },
    { providerContact: "attempted", httpAttempts: 0, oauthAttempts: 0 },
    { publication: "not_published_attested" },
    { finalStateBinding: null },
    { errorCode: "authentication_required" },
    { retryNotBeforeUnix: 1 },
  ];
  for (const o of overrides) bad(run([completed("calendar:grouped", o)]));
  bad(run([notExecuted("calendar:grouped", {
    providerContact: "attempted", httpAttempts: 1,
  })], { cycleStatus: "stopped" }));
  bad(run([failure("calendar:grouped", {
    dispatch: "not_dispatched", providerContact: "zero_attested",
    httpAttempts: 0, oauthAttempts: 0,
  })], { cycleStatus: "stopped" }));
});

test("closed error code, bounded retry/counters/evidence and zero capacity", () => {
  const failures = [
    { errorCode: "Bearer secret" }, { errorCode: "unauthorized_new_reason" },
    { retryNotBeforeUnix: -1 }, { retryNotBeforeUnix: Number.MAX_SAFE_INTEGER + 1 },
    { httpAttempts: -1 }, { oauthAttempts: Infinity }, { httpAttempts: NaN },
    { httpAttempts: 1_000_001 }, { evidenceRefs: Array(17).fill(REF) },
    { evidenceRefs: [REF, REF] }, { evidenceRefs: ["https://example.org/private"] },
    { evidenceRefs: ["sha256:" + "Z".repeat(64)] },
  ];
  for (const o of failures) bad(run([failure("calendar:grouped", o)], {
    cycleStatus: "stopped",
  }));
});
