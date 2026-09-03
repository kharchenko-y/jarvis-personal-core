export class SourceCapabilityError extends Error {
  constructor(message, code = "source_capability_error") {
    super(message);
    this.name = "SourceCapabilityError";
    this.code = code;
  }
}

export function requireVerifiedCapability({
  store,
  sourceType = "vu_moodle",
  sourceAccount,
  capability,
}) {
  if (!store || typeof store.getProjectionScope !== "function" || typeof store.getCurrentEntities !== "function") {
    throw new TypeError("Jarvis store with projection reads is required");
  }
  if (!sourceAccount) throw new TypeError("Source account is required");
  if (!capability) throw new TypeError("Capability name is required");

  const identity = { sourceType, sourceAccount, scope: "source_capabilities" };
  const projection = store.getProjectionScope(identity);
  if (projection?.status !== "verified") {
    throw new SourceCapabilityError(
      `Source capability snapshot must be verified before using ${capability}`,
      "source_capability_unverified",
    );
  }

  const snapshot = store.getCurrentEntities({
    ...identity,
    entityType: "source_capability_snapshot",
  })[0];
  if (!snapshot?.payload) {
    throw new SourceCapabilityError(
      `Verified source capability snapshot is missing before using ${capability}`,
      "source_capability_missing",
    );
  }

  const state = snapshot.payload.capabilities?.[capability];
  if (state?.status !== "available") {
    const missing = Array.isArray(state?.missing_functions) && state.missing_functions.length > 0
      ? ` Missing functions: ${state.missing_functions.join(", ")}.`
      : "";
    throw new SourceCapabilityError(
      `Source capability ${capability} is ${state?.status || "unknown"}.${missing}`,
      "source_capability_unavailable",
    );
  }

  return Object.freeze({
    capability,
    status: state.status,
    projection,
    snapshotLastVerifiedAt: snapshot.lastVerifiedAt,
  });
}
