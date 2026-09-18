import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  createAcademicRefreshMcpApp,
  executeAcademicRefreshTool,
} from "../src/mcp/academic-refresh-server.js";
import {
  buildAcademicWireObject,
  buildAdapterFailureWireObject,
  buildRuntimeBoundary,
} from "../src/mcp/academic-refresh-contract.js";

function config(overrides = {}) {
  return {
    dbPath: process.platform === "win32" ? "C:\\tmp\\jarvis.sqlite" : "/tmp/jarvis.sqlite",
    moodleAccount: "emokymai.vu.lt",
    calendarMode: "disabled",
    calendarAccount: null,
    gmailMode: "disabled",
    gmailAccount: null,
    mcpKey: "k".repeat(32),
    allowedHosts: ["127.0.0.1", "localhost"],
    port: 3100,
    storeRole: "test",
    runningSha: "unknown",
    instanceId: "test",
    bindingSetId: "0123456789abcdef01234567",
    horizonDays: 14,
    ...overrides,
  };
}

function coreFailureWire(cfg = config()) {
  return buildAcademicWireObject({
    runtimeBoundary: buildRuntimeBoundary(cfg),
    academicRefresh: { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } },
  });
}

test("tool handler serializes structured/text from same validated public object", async () => {
  const cfg = config();
  const result = await executeAcademicRefreshTool({
    args: {},
    config: cfg,
    deadlineAtMs: 20_000,
    requestEvaluationUnix: 10,
    nowMs: () => 10_000,
    workerRunner: async () => coreFailureWire(cfg),
  });
  assert.equal(result.isError, true);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  assert.equal(result.content[0].text, JSON.stringify(result.structuredContent));
  assert.equal(result.structuredContent.runtimeBoundary.databaseOriginAttestation, "not_proven");
});

test("tool handler maps Worker/deadline failure to finite sanitized adapter failure", async () => {
  const cfg = config();
  const result = await executeAcademicRefreshTool({
    args: {},
    config: cfg,
    deadlineAtMs: 9_999,
    requestEvaluationUnix: 10,
    nowMs: () => 10_000,
    workerRunner: async () => { throw new Error("SECRET_STACK_SENTINEL"); },
  });
  const parsed = JSON.parse(result.content[0].text);
  assert.equal(result.isError, true);
  assert.deepEqual(parsed.failure, {
    stage: "deadline",
    code: "request_deadline_exceeded",
    domainCode: null,
  });
  assert.equal(result.content[0].text.includes("SECRET_STACK_SENTINEL"), false);
});

test("/healthz is liveness/version only and never runs Worker", async () => {
  let workerCalls = 0;
  const cfg = config();
  const app = createAcademicRefreshMcpApp({
    config: cfg,
    workerRunner: async () => { workerCalls += 1; return coreFailureWire(cfg); },
    logger: () => {},
  });
  const server = await listen(app);
  try {
    const response = await fetch(server.url + "/healthz", { headers: { Host: "127.0.0.1" } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      ok: true,
      service: "jarvis-academic-refresh",
      version: "academic-refresh-mcp-adapter-v1",
    });
    assert.equal(workerCalls, 0);
  } finally {
    await close(server.server);
  }
});

test("host and bearer rejection happen before tool/Worker execution", async () => {
  let workerCalls = 0;
  const cfg = config();
  const app = createAcademicRefreshMcpApp({
    config: cfg,
    workerRunner: async () => { workerCalls += 1; return coreFailureWire(cfg); },
    logger: () => {},
  });
  const server = await listen(app);
  try {
    const wrongHost = await rawRequest(server.server.address().port, {
      host: "evil.test",
      authorization: "Bearer " + cfg.mcpKey,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    assert.equal(wrongHost.status, 403);

    const wrongAuth = await fetch(server.url + "/mcp", {
      method: "POST",
      headers: { Host: "127.0.0.1", "content-type": "application/json", authorization: "Bearer wrong" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    assert.equal(wrongAuth.status, 401);
    assert.equal(workerCalls, 0);
  } finally {
    await close(server.server);
  }
});

test("body overflow is finite and sanitized before MCP dispatch", async () => {
  const cfg = config();
  const app = createAcademicRefreshMcpApp({ config: cfg, logger: () => {} });
  const server = await listen(app);
  try {
    const response = await fetch(server.url + "/mcp", {
      method: "POST",
      headers: { Host: "127.0.0.1", "content-type": "application/json", authorization: "Bearer " + cfg.mcpKey },
      body: JSON.stringify({ padding: "x".repeat(70_000) }),
    });
    assert.equal(response.status, 413);
    const body = await response.json();
    assert.equal(body.error.data.failureCode, "request_body_too_large");
  } finally {
    await close(server.server);
  }
});

test("adapter failure object never carries raw exception/provider text", async () => {
  const cfg = config();
  const failure = buildAdapterFailureWireObject({
    runtimeBoundary: buildRuntimeBoundary(cfg),
    stage: "database",
    code: "database_unavailable",
    domainCode: "database_read_failed",
  });
  const result = await executeAcademicRefreshTool({
    args: {},
    config: cfg,
    deadlineAtMs: 20_000,
    requestEvaluationUnix: 10,
    nowMs: () => 10_000,
    workerRunner: async () => failure,
  });
  const serialized = JSON.stringify(result);
  for (const sentinel of ["SECRET", "stack", cfg.dbPath, cfg.moodleAccount]) {
    assert.equal(serialized.includes(sentinel), false);
  }
});

function rawRequest(port, { host, authorization, body }) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: "127.0.0.1",
      port,
      path: "/mcp",
      method: "POST",
      headers: {
        Host: host,
        "content-type": "application/json",
        authorization,
        "content-length": Buffer.byteLength(body, "utf8"),
      },
    }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { text += chunk; });
      response.on("end", () => resolve({ status: response.statusCode, body: text }));
    });
    request.on("error", reject);
    request.end(body);
  });
}

async function listen(app) {
  const server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    instance.once("error", reject);
  });
  const address = server.address();
  return { server, url: "http://127.0.0.1:" + address.port };
}

function close(server) {
  return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
