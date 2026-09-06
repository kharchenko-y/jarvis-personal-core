import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson } from "../src/canonical.js";
import {
  buildContextPack,
  CONTEXT_PACK_BUDGET_UNIT,
  CONTEXT_PACK_VERSION,
  ContextPackError,
} from "../src/context/context-pack.js";
import { syntheticContextPackCandidates } from "./fixtures/context-pack-v1.js";

function generousBudget() {
  return { maxItems: 20, maxContextBytes: 100_000 };
}

test("ContextPack v1 is deterministic across candidate input order", () => {
  const candidates = syntheticContextPackCandidates();
  const forward = buildContextPack({ candidates, budget: generousBudget() });
  const reverse = buildContextPack({ candidates: [...candidates].reverse(), budget: generousBudget() });

  assert.equal(canonicalJson(forward), canonicalJson(reverse));
  assert.deepEqual(
    forward.included.map((entry) => entry.candidate.id),
    ["assignment:networks-lab", "schedule:room-change", "course:unknown-materials", "exam:conflicted-date"],
  );
});

test("budget is model-agnostic canonical UTF-8 bytes and never claims an exact token budget", () => {
  const pack = buildContextPack({ candidates: syntheticContextPackCandidates(), budget: generousBudget() });

  assert.equal(pack.version, CONTEXT_PACK_VERSION);
  assert.equal(pack.budget.unit, CONTEXT_PACK_BUDGET_UNIT);
  assert.equal(pack.budget.unit, "canonical_utf8_bytes");
  assert.equal(pack.budget.scope, "included_candidate_payload_only");
  assert.equal(pack.budget.tokenizerAdapter, null);
  assert.equal(pack.budget.tokenBudgetClaimed, false);
  assert.equal(pack.budget.diagnosticsBudgeted, false);
  assert.equal(pack.usage.contextBytes <= pack.budget.maxContextBytes, true);
  assert.equal(pack.usage.includedItems <= pack.budget.maxItems, true);
});

test("UNKNOWN, STALE, PARTIAL and conflicts remain explicit even when every candidate is excluded", () => {
  const pack = buildContextPack({
    candidates: syntheticContextPackCandidates(),
    budget: { maxItems: 0, maxContextBytes: 0 },
  });

  assert.equal(pack.included.length, 0);
  assert.equal(pack.excluded.length, 4);

  const stale = pack.safetyLedger.find((entry) => entry.candidateId === "schedule:room-change");
  assert.deepEqual(
    { included: stale.included, freshness: stale.freshnessState, coverage: stale.coverageState },
    { included: false, freshness: "STALE", coverage: "PARTIAL" },
  );

  const unknown = pack.safetyLedger.find((entry) => entry.candidateId === "course:unknown-materials");
  assert.deepEqual(
    [unknown.knowledgeState, unknown.freshnessState, unknown.coverageState],
    ["UNKNOWN", "UNKNOWN", "UNKNOWN"],
  );

  const conflicted = pack.safetyLedger.find((entry) => entry.candidateId === "exam:conflicted-date");
  assert.equal(conflicted.conflicts.length, 1);
  assert.equal(conflicted.conflicts[0].id, "conflict:exam-date");
  assert.equal(conflicted.conflicts[0].reviewRequired, true);
});

test("ContextPack copies trust, authority and freshness without upgrading or rewriting them", () => {
  const candidate = syntheticContextPackCandidates()[1];
  const pack = buildContextPack({ candidates: [candidate], budget: generousBudget() });
  const packed = pack.included[0].candidate;

  assert.equal(packed.trust, candidate.trust);
  assert.equal(packed.authority, candidate.authority);
  assert.deepEqual(packed.state, candidate.state);
  assert.equal(pack.sourceOfTruth, false);
  assert.equal(pack.authorityMutationAllowed, false);
  assert.equal(pack.freshnessMutationAllowed, false);
});

test("every inclusion and exclusion decision is explainable", () => {
  const candidates = syntheticContextPackCandidates().slice(0, 2);
  const oneCandidateBytes = Buffer.byteLength(canonicalJson(candidates[0]), "utf8");
  const pack = buildContextPack({
    candidates,
    budget: { maxItems: 1, maxContextBytes: oneCandidateBytes },
  });

  assert.equal(pack.included[0].inclusion.reason, "selected_by_priority_within_budget");
  assert.equal(pack.included[0].inclusion.contextBytes, oneCandidateBytes);
  assert.equal(pack.excluded[0].candidateId, "schedule:room-change");
  assert.equal(pack.excluded[0].reason, "budget_item_limit");
  assert.equal(Number.isSafeInteger(pack.excluded[0].candidateContextBytes), true);
});

test("an oversized higher-priority candidate does not prevent a smaller valid candidate from fitting", () => {
  const huge = {
    ...syntheticContextPackCandidates()[0],
    id: "huge",
    selectionPriority: 100,
    content: { text: "x".repeat(2_000) },
  };
  const small = {
    ...syntheticContextPackCandidates()[0],
    id: "small",
    selectionPriority: 10,
    content: { text: "ok" },
  };
  const smallBytes = Buffer.byteLength(canonicalJson(small), "utf8");
  const pack = buildContextPack({
    candidates: [huge, small],
    budget: { maxItems: 2, maxContextBytes: smallBytes },
  });

  assert.deepEqual(pack.included.map((entry) => entry.candidate.id), ["small"]);
  assert.equal(pack.excluded.find((entry) => entry.candidateId === "huge").reason, "candidate_exceeds_byte_budget");
});

test("malformed and ambiguous candidates fail closed", () => {
  const valid = syntheticContextPackCandidates()[0];
  const cases = [
    [{ ...valid, state: { ...valid.state, freshness: "maybe" } }, "invalid_context_pack_state"],
    [{ ...valid, provenance: [] }, "invalid_context_pack_provenance"],
    [{ ...valid, selectionPriority: 1.5 }, "invalid_context_pack_integer"],
    [{ ...valid, content: { unsafe: undefined } }, "invalid_context_pack_json"],
  ];

  for (const [candidate, code] of cases) {
    assert.throws(
      () => buildContextPack({ candidates: [candidate], budget: generousBudget() }),
      (error) => error instanceof ContextPackError && error.code === code,
    );
  }

  assert.throws(
    () => buildContextPack({ candidates: [valid, { ...valid }], budget: generousBudget() }),
    (error) => error instanceof ContextPackError && error.code === "duplicate_context_pack_candidate_id",
  );
});

test("output is deeply frozen and input candidates remain untouched", () => {
  const candidates = syntheticContextPackCandidates();
  const before = canonicalJson(candidates);
  const pack = buildContextPack({ candidates, budget: generousBudget() });

  assert.equal(canonicalJson(candidates), before);
  assert.equal(Object.isFrozen(pack), true);
  assert.equal(Object.isFrozen(pack.included), true);
  assert.equal(Object.isFrozen(pack.included[0].candidate.content), true);
  assert.equal(Object.isFrozen(pack.safetyLedger[0]), true);
});
