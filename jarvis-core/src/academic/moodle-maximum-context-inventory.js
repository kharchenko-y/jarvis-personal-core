import { MOODLE_CANDIDATE_READ_SURFACES } from "../../../vu-moodle-connector/src/candidate-surfaces.js";

export function buildMoodleMaximumContextInventory(snapshot) {
  if (snapshot !== null && snapshot !== undefined && typeof snapshot !== "object") {
    throw new TypeError("snapshot must be an object or null");
  }
  const payload = snapshot || null;
  const discovered = Array.isArray(payload?.candidateReadSurfaces)
    ? new Map(payload.candidateReadSurfaces.map((item) => [item?.id, item]).filter(([id]) => typeof id === "string"))
    : new Map();
  const candidates = MOODLE_CANDIDATE_READ_SURFACES.map((surface) => {
    const evidence = discovered.get(surface.id);
    return Object.freeze({
      id: surface.id,
      priority: surface.priority,
      domain: surface.domain,
      functions: surface.functions,
      discoveryStatus: normalizeDiscoveryStatus(evidence?.discoveryStatus),
      advertisedFunctions: Object.freeze(validStrings(evidence?.advertisedFunctions)),
      missingFunctions: Object.freeze(validStrings(evidence?.missingFunctions)),
      connectorAuthorization: "not_allowlisted",
      runtimeStatus: "untried",
      value: surface.value,
    });
  });

  const discoveryAvailable = candidates.some((item) => item.discoveryStatus !== "snapshot_predates_discovery");
  return Object.freeze({
    version: "moodle-maximum-context-inventory-v1",
    snapshotAvailable: payload !== null,
    advertisedFunctionList: payload?.advertisedFunctionList === true,
    discoveryAvailable,
    audited: Object.freeze({
      supportedFunctions: Object.freeze(validStrings(payload?.supportedFunctions)),
      unavailableFunctions: Object.freeze(validStrings(payload?.unavailableFunctions)),
      effectiveCapabilitiesPresent: Boolean(payload?.capabilities && typeof payload.capabilities === "object"),
    }),
    candidates: Object.freeze(candidates),
    summary: Object.freeze({
      candidateSurfaces: candidates.length,
      advertised: candidates.filter((item) => item.discoveryStatus === "advertised").length,
      partial: candidates.filter((item) => item.discoveryStatus === "partial").length,
      notAdvertised: candidates.filter((item) => item.discoveryStatus === "not_advertised").length,
      unknown: candidates.filter((item) => ["unknown", "snapshot_predates_discovery"].includes(item.discoveryStatus)).length,
      criticalAdvertised: candidates.filter((item) => item.priority === "critical" && item.discoveryStatus === "advertised").length,
      highAdvertised: candidates.filter((item) => item.priority === "high" && item.discoveryStatus === "advertised").length,
    }),
    limitation: discoveryAvailable
      ? null
      : Object.freeze({
          source: "moodle_capability_inventory",
          code: payload ? "capability_snapshot_predates_maximum_context_discovery" : "capability_snapshot_uninitialized",
          message: payload
            ? "The current Moodle capability snapshot predates maximum-context candidate discovery; refresh source_capabilities before interpreting candidate absence."
            : "Moodle capability snapshot is unavailable; candidate read surfaces are unknown.",
        }),
  });
}

function normalizeDiscoveryStatus(value) {
  return new Set(["advertised", "partial", "not_advertised", "unknown"]).has(value)
    ? value
    : "snapshot_predates_discovery";
}

function validStrings(values) {
  return Array.isArray(values)
    ? values.filter((value) => typeof value === "string" && value.length > 0)
    : [];
}
