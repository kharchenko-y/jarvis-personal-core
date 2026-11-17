// SDR-1 entry of the published generation (#181). Off unless a publication root is configured.
// begin(): record the attempt (bounded lock wait). complete(): after SDR-1's own post-run check,
// build a verified candidate from the live World State (write slot held while copying) and commit
// it with per-source results in one lock hold. Any failure keeps the previously admitted
// generation and is reported as a bounded status; it never fails or latches the SDR-1 run.
import { createPublicationCandidate } from "../publication/publication-candidate.js";
import {
  PUBLICATION_SOURCES,
  commitPublicationAttempt,
  startPublicationAttempt,
} from "../publication/publication-store.js";

const SAFE_CODE = /^[a-z0-9][a-z0-9_.-]{0,95}$/;

function safeCode(error, fallback) {
  const code = error?.code;
  return typeof code === "string" && SAFE_CODE.test(code) ? code : fallback;
}

function statusForCode(code) {
  if (code === "publication_lock_contended" || code === "publication_write_slot_busy") return "deferred";
  if (["publication_not_enabled", "publication_revoked", "publication_binding_mismatch", "publication_epoch_mismatch",
    "publication_metadata_invalid", "attempt_finish_rejected"].includes(code)) return "refused";
  return "failed";
}

export function createSdr1Publisher({
  root,
  dbPath,
  lockWaitMs = 2_000,
  createCandidate = createPublicationCandidate,
  faults = null,
} = {}) {
  if (typeof root !== "string" || typeof dbPath !== "string") throw new TypeError("publisher root and dbPath are required");
  return Object.freeze({
    async begin({ sources, nowUnix }) {
      try {
        const identity = await startPublicationAttempt(root, {
          boundSources: sources, onlyBound: true, nowUnix, waitMs: lockWaitMs,
        });
        return Object.freeze({ status: "started", code: null, identity });
      } catch (error) {
        const code = safeCode(error, "publication_failed");
        return Object.freeze({ status: statusForCode(code), code, identity: null });
      }
    },

    async complete({ attempt, outcome, sources, publishCopy, nowUnix }) {
      if (!attempt || attempt.status !== "started") return attempt ? summary(attempt.status, attempt.code) : null;
      const identity = attempt.identity;
      const results = Object.fromEntries(identity.boundSources.map((source) => [source, sources[source] ?? "unknown"]));
      let candidate = null;
      let candidateCode = null;
      if (publishCopy) {
        try {
          candidate = await createCandidate({ root, dbPath, binding: identity.binding });
        } catch (error) {
          candidateCode = safeCode(error, "publication_candidate_failed");
        }
      }
      try {
        const committed = await commitPublicationAttempt(root, identity, {
          outcome, sources: results, candidate, nowUnix, waitMs: lockWaitMs, faults,
        });
        const status = candidateCode !== null ? statusForCode(candidateCode)
          : committed.publication === "published" ? "published"
            : committed.publication === "unchanged" ? "unchanged" : "restrictions_only";
        return summary(status, candidateCode, committed);
      } catch (error) {
        const code = safeCode(error, "publication_failed");
        return summary(statusForCode(code), code);
      }
    },
  });
}

function summary(status, code, committed = null) {
  return Object.freeze({
    status,
    code,
    generationChanged: committed?.publication === "published",
    restrictedSources: Object.freeze(committed ? [...committed.restrictedSources] : []),
    retentionSkipped: committed?.retention?.skipped ?? null,
  });
}

/** Per-source result of one SDR-1 run for the publication manifest. */
export function sdr1PublicationSourceResults({ plan, excluded = [], cycle = null, outcome }) {
  const out = {};
  for (const source of PUBLICATION_SOURCES) {
    if (excluded.some((entry) => entry.source === source)) {
      out[source] = "excluded_error";
      continue;
    }
    const step = plan?.sources?.find((entry) => entry.source === source);
    if (!step || step.decision !== "refresh") {
      out[source] = "not_due";
      continue;
    }
    if (outcome === "recovery_required") {
      out[source] = "blocked";
      continue;
    }
    const result = cycle?.outcomes?.find((entry) => entry.source === source);
    out[source] = result?.status === "verified" ? "verified"
      : result?.status === "skipped" ? "blocked"
        : "failed";
  }
  return out;
}
