import express from "express";
import { timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import * as z from "zod/v4";
import {
  ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
  ACADEMIC_REFRESH_MCP_ANNOTATIONS,
  ACADEMIC_REFRESH_MCP_LIMITS,
  ACADEMIC_REFRESH_MCP_TOOL_NAME,
  ACADEMIC_REFRESH_MCP_WIRE_VERSION,
  AcademicRefreshMcpContractError,
  buildAdapterFailureWireObject,
  buildRuntimeBoundary,
  toolResultFromPublicObject,
  validatePublicWireObject,
} from "./academic-refresh-contract.js";
import {
  AcademicRefreshMcpConfigurationError,
  loadAcademicRefreshMcpConfig,
  workerRuntimeConfig,
} from "./academic-refresh-config.js";

const TOOL_DESCRIPTION = "Read the current admitted Jarvis academic state from local read-only World State. This tool does not contact Moodle, Gmail, Calendar, or any provider; does not perform a live refresh; does not compute temporal new/no-changes; Gmail is health-only; omitted safety families are not evidence of absence.";

export function createAcademicRefreshMcpApp({
  config,
  workerRunner = runRequestWorker,
  nowMs = () => Date.now(),
  logger = defaultLogger,
} = {}) {
  const app = express();
  let activeRequests = 0;

  app.get("/healthz", (req, res) => {
    if (!hostAllowed(req, config.allowedHosts)) return sendHttpFailure(res, 403, -32002, "Host not allowed", "host_not_allowed");
    return res.status(200).json({
      ok: true,
      service: "jarvis-academic-refresh",
      version: ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
    });
  });

  app.use("/mcp", (req, res, next) => {
    const startedAtMs = nowMs();
    req.academicRefreshRequest = {
      startedAtMs,
      deadlineAtMs: startedAtMs + ACADEMIC_REFRESH_MCP_LIMITS.requestDeadlineMs,
      released: false,
    };
    const timer = setTimeout(() => {
      req.academicRefreshRequest.deadlineExpired = true;
      if (!res.headersSent) {
        sendHttpFailure(res, 504, -32005, "Request deadline exceeded", "request_deadline_exceeded");
      }
    }, ACADEMIC_REFRESH_MCP_LIMITS.requestDeadlineMs);
    timer.unref?.();
    const clear = () => clearTimeout(timer);
    res.once("finish", clear);
    res.once("close", clear);
    next();
  });

  app.use("/mcp", (req, res, next) => {
    if (!hostAllowed(req, config.allowedHosts)) return sendHttpFailure(res, 403, -32002, "Host not allowed", "host_not_allowed");
    if (req.method !== "POST") return sendHttpFailure(res, 405, -32000, "Method not allowed", "method_not_allowed");
    if (!authorized(req.headers.authorization, config.mcpKey)) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="jarvis-academic-refresh"');
      return sendHttpFailure(res, 401, -32001, "Authentication required", "authentication_required");
    }
    const encoding = req.headers["content-encoding"];
    if (encoding !== undefined && String(encoding).toLowerCase() !== "identity") {
      return sendHttpFailure(res, 400, -32600, "Invalid request body", "invalid_request_body");
    }
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (!contentType.startsWith("application/json")) {
      return sendHttpFailure(res, 400, -32600, "Invalid request body", "invalid_request_body");
    }
    if (activeRequests >= ACADEMIC_REFRESH_MCP_LIMITS.maxActiveRequests) {
      return sendHttpFailure(res, 429, -32004, "Concurrency limit exceeded", "concurrency_limit_exceeded");
    }
    activeRequests += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      activeRequests -= 1;
    };
    res.once("finish", release);
    res.once("close", release);
    next();
  });

  app.use("/mcp", express.json({
    limit: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestBodyUtf8Bytes,
    strict: true,
    type: "application/json",
  }));

  app.post("/mcp", async (req, res) => {
    const requestState = req.academicRefreshRequest;
    if (!requestState || requestState.deadlineExpired || nowMs() >= requestState.deadlineAtMs) {
      if (!res.headersSent) sendHttpFailure(res, 504, -32005, "Request deadline exceeded", "request_deadline_exceeded");
      return;
    }
    if (!validJsonRpcEnvelope(req.body)) {
      return sendHttpFailure(res, 400, -32600, "Invalid request body", "invalid_request_body");
    }
    if (req.body.method === "tools/call" && !validToolCall(req.body.params)) {
      return sendHttpFailure(res, 400, -32600, "Invalid request body", "invalid_request_body");
    }

    const abortController = new AbortController();
    const onAbort = () => abortController.abort();
    req.once("aborted", onAbort);
    res.once("close", () => { if (!res.writableFinished) onAbort(); });

    const mcpServer = createMcpServer({
      config,
      deadlineAtMs: requestState.deadlineAtMs,
      requestEvaluationUnix: Math.floor(requestState.startedAtMs / 1000),
      signal: abortController.signal,
      workerRunner,
      nowMs,
    });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      if (!res.headersSent) {
        sendHttpFailure(res, 500, -32603, "Internal transport error", "internal_transport_error");
      }
    } finally {
      try { await transport.close(); } catch { /* sanitized terminal cleanup */ }
      try { await mcpServer.close(); } catch { /* sanitized terminal cleanup */ }
      safeLog(logger, {
        event: "mcp_request_terminal",
        adapterVersion: ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
        wireVersion: ACADEMIC_REFRESH_MCP_WIRE_VERSION,
        academicRefreshVersion: "academic-refresh-v1",
        runningSha: config.runningSha,
        storeRoleConfigured: config.storeRole,
        storeRoleAttestation: "not_proven",
        bindingSetId: config.bindingSetId,
        terminalCode: res.statusCode >= 400 ? "transport_failure" : "completed",
        durationMs: Math.max(0, nowMs() - requestState.startedAtMs),
        activeRequests,
      });
    }
  });

  app.use("/mcp", (error, _req, res, _next) => {
    if (res.headersSent) return;
    const tooLarge = error?.type === "entity.too.large" || error?.status === 413;
    sendHttpFailure(
      res,
      tooLarge ? 413 : 400,
      tooLarge ? -32003 : -32600,
      tooLarge ? "Request body too large" : "Invalid request body",
      tooLarge ? "request_body_too_large" : "invalid_request_body",
    );
  });

  app.use((_req, res) => res.status(404).json({
    error: { code: "not_found" },
  }));

  return app;
}

export function createMcpServer({
  config,
  deadlineAtMs,
  requestEvaluationUnix,
  signal,
  workerRunner,
  nowMs,
}) {
  const server = new McpServer({
    name: "jarvis-academic-refresh",
    version: ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
  });
  server.registerTool(ACADEMIC_REFRESH_MCP_TOOL_NAME, {
    title: "Read current admitted academic state",
    description: TOOL_DESCRIPTION,
    inputSchema: z.object({}).strict(),
    annotations: ACADEMIC_REFRESH_MCP_ANNOTATIONS,
  }, async (args) => executeAcademicRefreshTool({
    args,
    config,
    deadlineAtMs,
    requestEvaluationUnix,
    signal,
    workerRunner,
    nowMs,
  }));
  return server;
}

export async function executeAcademicRefreshTool({
  args = {},
  config,
  deadlineAtMs,
  requestEvaluationUnix,
  signal,
  workerRunner = runRequestWorker,
  nowMs = () => Date.now(),
} = {}) {
  if (!args || typeof args !== "object" || Array.isArray(args) || Object.keys(args).length !== 0) {
    return boundedFailureResult(config, "transport", "invalid_request_body", null);
  }
  const remainingMs = deadlineAtMs - nowMs();
  if (remainingMs <= 0 || signal?.aborted) {
    return boundedFailureResult(config, "deadline", "request_deadline_exceeded", null);
  }
  let publicObject;
  try {
    publicObject = await workerRunner({
      config: workerRuntimeConfig(config),
      nowUnix: requestEvaluationUnix,
      deadlineAtMs,
      signal,
      nowMs,
    });
    publicObject = validatePublicWireObject(publicObject);
  } catch (error) {
    const deadline = error?.code === "request_deadline_exceeded" || signal?.aborted;
    publicObject = buildAdapterFailureWireObject({
      runtimeBoundary: buildRuntimeBoundary(config),
      stage: deadline ? "deadline" : "transport",
      code: deadline ? "request_deadline_exceeded" : "internal_transport_error",
      domainCode: null,
    });
  }
  try {
    return toolResultFromPublicObject(publicObject);
  } catch (error) {
    if (error instanceof AcademicRefreshMcpContractError && error.code === "response_limit_exceeded") {
      return boundedFailureResult(config, "serialization", "response_limit_exceeded", null);
    }
    return boundedFailureResult(config, "serialization", "internal_transport_error", null);
  }
}

export function runRequestWorker({ config, nowUnix, deadlineAtMs, signal, nowMs = () => Date.now() }) {
  const remainingMs = deadlineAtMs - nowMs();
  if (remainingMs <= 0) return Promise.reject(workerFailure("request_deadline_exceeded"));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./academic-refresh-worker.js", import.meta.url), {
      workerData: { config, nowUnix },
      env: {},
    });
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      fn(value);
    };
    const terminateAndReject = (code) => {
      void worker.terminate();
      settle(reject, workerFailure(code));
    };
    const timer = setTimeout(() => terminateAndReject("request_deadline_exceeded"), remainingMs);
    timer.unref?.();
    const onAbort = () => terminateAndReject("request_deadline_exceeded");
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.once("message", (message) => settle(resolve, message));
    worker.once("error", () => settle(reject, workerFailure("internal_transport_error")));
    worker.once("exit", (code) => {
      if (!settled && code !== 0) settle(reject, workerFailure("internal_transport_error"));
    });
  });
}

function boundedFailureResult(config, stage, code, domainCode) {
  const publicObject = buildAdapterFailureWireObject({
    runtimeBoundary: buildRuntimeBoundary(config),
    stage,
    code,
    domainCode,
  });
  return toolResultFromPublicObject(publicObject);
}

function validJsonRpcEnvelope(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) || body.jsonrpc !== "2.0"
    || typeof body.method !== "string") return false;
  if (body.method.startsWith("notifications/")) return true;
  return Object.hasOwn(body, "id");
}

function validToolCall(params) {
  if (!params || typeof params !== "object" || Array.isArray(params)
    || params.name !== ACADEMIC_REFRESH_MCP_TOOL_NAME) return false;
  const args = params.arguments;
  return args === undefined || (args && typeof args === "object" && !Array.isArray(args) && Object.keys(args).length === 0);
}

function hostAllowed(req, allowedHosts) {
  const raw = req.headers.host;
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 300) return false;
  try {
    const parsed = new URL("http://" + raw);
    const hostname = parsed.hostname.toLowerCase();
    return allowedHosts.includes(hostname);
  } catch {
    return false;
  }
}

function authorized(header, key) {
  if (typeof header !== "string" || !header.startsWith("Bearer ") || header.indexOf("Bearer ", 1) !== -1) return false;
  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(key);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function sendHttpFailure(res, status, rpcCode, message, failureCode) {
  return res.status(status).json({
    jsonrpc: "2.0",
    error: { code: rpcCode, message, data: { failureCode } },
    id: null,
  });
}

function workerFailure(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function safeLog(logger, record) {
  const allowed = {};
  for (const key of [
    "event", "adapterVersion", "wireVersion", "academicRefreshVersion", "runningSha",
    "storeRoleConfigured", "storeRoleAttestation", "bindingSetId", "terminalCode", "durationMs", "activeRequests",
  ]) {
    if (Object.hasOwn(record, key)) allowed[key] = record[key];
  }
  try { logger(allowed); } catch { /* observability cannot affect authority */ }
}

function defaultLogger(record) {
  process.stderr.write(JSON.stringify(record) + "\n");
}

export function isMainModule(metaUrl, argvPath) {
  return Boolean(argvPath && metaUrl === pathToFileURL(argvPath).href);
}

if (isMainModule(import.meta.url, process.argv[1])) {
  try {
    const config = loadAcademicRefreshMcpConfig(process.env);
    const app = createAcademicRefreshMcpApp({ config });
    app.listen(config.port, "127.0.0.1", () => {
      defaultLogger({
        event: "mcp_server_started",
        adapterVersion: ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
        wireVersion: ACADEMIC_REFRESH_MCP_WIRE_VERSION,
        academicRefreshVersion: "academic-refresh-v1",
        runningSha: config.runningSha,
        storeRoleConfigured: config.storeRole,
        storeRoleAttestation: "not_proven",
        bindingSetId: config.bindingSetId,
        terminalCode: "listening",
        durationMs: 0,
        activeRequests: 0,
      });
    });
  } catch (error) {
    const code = error instanceof AcademicRefreshMcpConfigurationError ? error.code : "mcp_configuration_invalid";
    defaultLogger({
      event: "mcp_server_start_failed",
      adapterVersion: ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
      wireVersion: ACADEMIC_REFRESH_MCP_WIRE_VERSION,
      academicRefreshVersion: "academic-refresh-v1",
      runningSha: "unknown",
      storeRoleConfigured: "unknown",
      storeRoleAttestation: "not_proven",
      bindingSetId: "unknown",
      terminalCode: code,
      durationMs: 0,
      activeRequests: 0,
    });
    process.exitCode = 1;
  }
}
