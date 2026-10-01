import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { executeAcademicRefreshRuntimeV2 } from "./academic-refresh-runtime.js";
import { buildAdapterFailureWireObjectV2, buildRuntimeBoundary } from "./academic-refresh-contract.js";

export function runAcademicRefreshWorker(data = workerData) {
  const config = data?.config;
  const nowUnix = data?.nowUnix;
  if (!config || !Number.isSafeInteger(nowUnix) || nowUnix < 0) {
    return buildAdapterFailureWireObjectV2({
      runtimeBoundary: buildRuntimeBoundary(config || {
        storeRole: "test", calendarMode: "disabled", gmailMode: "disabled",
      }),
      stage: "transport",
      code: "internal_transport_error",
      domainCode: null,
    });
  }
  return executeAcademicRefreshRuntimeV2({
    config,
    nowUnix,
    testLifecycleControl: data?.testLifecycleControl ?? null,
  });
}

if (!isMainThread) {
  let result;
  try {
    result = runAcademicRefreshWorker(workerData);
  } catch {
    const config = workerData?.config || { storeRole: "test", calendarMode: "disabled", gmailMode: "disabled" };
    result = buildAdapterFailureWireObjectV2({
      runtimeBoundary: buildRuntimeBoundary(config),
      stage: "transport",
      code: "internal_transport_error",
      domainCode: null,
    });
  }
  parentPort?.postMessage(result);
}
