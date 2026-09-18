import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import {
  admitHeaders,
  createAcademicRefreshHttpServer,
  createAcademicRefreshMcpApp,
  executeAcademicRefreshTool,
  installBoundedJsonRpcResponseBuffer,
  validateRequestStructure,
} from "../src/mcp/academic-refresh-server.js";
import {
  ACADEMIC_REFRESH_MCP_LIMITS,
  buildAcademicWireObject,
  buildAdapterFailureWireObject,
  buildRuntimeBoundary,
  toolResultFromPublicObject,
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

function representedBoundary(cfg = config()) {
  return buildRuntimeBoundary(cfg, {
    representations: { moodle: "represented", calendar: "disabled", gmail: "disabled" },
  });
}

function coreFailureWire(cfg = config()) {
  return buildAcademicWireObject({
    runtimeBoundary: representedBoundary(cfg),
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
  assert.equal(result.structuredContent.runtimeBoundary.sourceBindings[0].representation, "represented");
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
  assert.equal(parsed.runtimeBoundary.sourceBindings[0].representation, "not_evaluated");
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
    const response = await fetch(server.url + "/healthz");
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
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
    const wrongHost = await rawRequest(server.server.address().port, {
      host: "evil.test",
      authorization: "Bearer " + cfg.mcpKey,
      body,
    });
    assert.equal(wrongHost.status, 403);
    assert.equal(JSON.parse(wrongHost.body).error.data.failureCode, "host_not_allowed");

    const wrongAuth = await rawRequest(server.server.address().port, {
      host: "127.0.0.1",
      authorization: "Bearer wrong",
      body,
    });
    assert.equal(wrongAuth.status, 401);
    assert.equal(workerCalls, 0);
  } finally {
    await close(server.server);
  }
});

test("incoming Host authority is lowercase-exact with optional numeric port", async () => {
  let workerCalls = 0;
  const cfg = config();
  const app = createAcademicRefreshMcpApp({
    config: cfg,
    workerRunner: async () => { workerCalls += 1; return coreFailureWire(cfg); },
    logger: () => {},
  });
  const server = await listen(app);
  const port = server.server.address().port;
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
  try {
    for (const host of ["LOCALHOST", "LocalHost:" + port]) {
      const response = await rawRequest(port, {
        host,
        authorization: "Bearer " + cfg.mcpKey,
        body,
      });
      assert.equal(response.status, 403);
      assert.equal(JSON.parse(response.body).error.data.failureCode, "host_not_allowed");
    }

    const lowercaseWithPort = await rawRequest(port, {
      host: "localhost:" + port,
      authorization: "Bearer " + cfg.mcpKey,
      body,
    });
    assert.notEqual(lowercaseWithPort.status, 403);
    assert.equal(workerCalls, 0);
  } finally {
    await close(server.server);
  }
});

test("Origin, compressed body and non-JSON media have distinct finite failures", async () => {
  const cfg = config();
  const app = createAcademicRefreshMcpApp({ config: cfg, logger: () => {} });
  const server = await listen(app);
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
  try {
    const origin = await rawRequest(server.server.address().port, {
      host: "127.0.0.1", authorization: "Bearer " + cfg.mcpKey, body,
      extraHeaders: { Origin: "https://example.test" },
    });
    assert.equal(origin.status, 403);
    assert.equal(JSON.parse(origin.body).error.data.failureCode, "origin_not_allowed");

    const encoded = await rawRequest(server.server.address().port, {
      host: "127.0.0.1", authorization: "Bearer " + cfg.mcpKey, body,
      extraHeaders: { "Content-Encoding": "gzip" },
    });
    assert.equal(encoded.status, 415);
    assert.equal(JSON.parse(encoded.body).error.data.failureCode, "content_encoding_not_allowed");

    const media = await rawRequest(server.server.address().port, {
      host: "127.0.0.1", authorization: "Bearer " + cfg.mcpKey, body,
      contentType: "text/plain",
    });
    assert.equal(media.status, 415);
    assert.equal(JSON.parse(media.body).error.data.failureCode, "unsupported_media_type");
  } finally {
    await close(server.server);
  }
});

test("duplicate sensitive headers and malformed Host grammar fail closed", () => {
  const cfg = config();
  const duplicate = admitHeaders({
    rawHeaders: ["Host", "127.0.0.1", "Authorization", "Bearer a", "authorization", "Bearer b"],
  }, cfg.allowedHosts);
  assert.equal(duplicate.code, "request_structure_invalid");

  const malformed = admitHeaders({
    rawHeaders: ["Host", "user@127.0.0.1"],
  }, cfg.allowedHosts);
  assert.equal(malformed.code, "host_not_allowed");

  const tooMany = [];
  for (let index = 0; index < 65; index += 1) tooMany.push("X-Test-" + index, "1");
  const overflow = admitHeaders({ rawHeaders: tooMany }, cfg.allowedHosts);
  assert.equal(overflow.code, "request_headers_too_large");
});

test("JSON structural preflight enforces depth, nodes, keys, arrays and strings", () => {
  assert.equal(validateRequestStructure({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }), true);

  let deep = {};
  let cursor = deep;
  for (let index = 0; index < 34; index += 1) {
    cursor.next = {};
    cursor = cursor.next;
  }
  assert.equal(validateRequestStructure(deep), false);

  assert.equal(validateRequestStructure({ values: Array.from({ length: 257 }, () => 1) }), false);
  assert.equal(validateRequestStructure({ text: "x".repeat(16_385) }), false);
  assert.equal(validateRequestStructure(Object.fromEntries(
    Array.from({ length: 129 }, (_, index) => ["k" + index, index]),
  )), false);
});

test("body overflow and invalid request structure are finite before MCP dispatch", async () => {
  let workerCalls = 0;
  const cfg = config();
  const app = createAcademicRefreshMcpApp({
    config: cfg,
    workerRunner: async () => { workerCalls += 1; return coreFailureWire(cfg); },
    logger: () => {},
  });
  const server = await listen(app);
  try {
    const overflow = await rawRequest(server.server.address().port, {
      host: "127.0.0.1",
      authorization: "Bearer " + cfg.mcpKey,
      body: JSON.stringify({ padding: "x".repeat(70_000) }),
    });
    assert.equal(overflow.status, 413);
    assert.equal(JSON.parse(overflow.body).error.data.failureCode, "request_body_too_large");

    const structural = await rawRequest(server.server.address().port, {
      host: "127.0.0.1",
      authorization: "Bearer " + cfg.mcpKey,
      body: JSON.stringify(Array.from({ length: 2 }, () => ({ jsonrpc: "2.0" }))),
    });
    assert.equal(structural.status, 400);
    assert.equal(JSON.parse(structural.body).error.data.failureCode, "request_structure_invalid");
    assert.equal(workerCalls, 0);
  } finally {
    await close(server.server);
  }
});

test("unknown tool arguments fail before Worker", async () => {
  let workerCalls = 0;
  const cfg = config();
  const app = createAcademicRefreshMcpApp({
    config: cfg,
    workerRunner: async () => { workerCalls += 1; return coreFailureWire(cfg); },
    logger: () => {},
  });
  const server = await listen(app);
  try {
    const request = await rawRequest(server.server.address().port, {
      host: "127.0.0.1",
      authorization: "Bearer " + cfg.mcpKey,
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "jarvis_academic_refresh", arguments: { account: "forbidden" } },
      }),
    });
    assert.equal(request.status, 400);
    assert.equal(JSON.parse(request.body).error.data.failureCode, "request_structure_invalid");
    assert.equal(workerCalls, 0);
  } finally {
    await close(server.server);
  }
});

test("complete JSON-RPC response buffer replaces overflow instead of truncating", () => {
  const ended = [];
  const headers = new Map();
  const res = {
    destroyed: false,
    statusCode: 200,
    write(chunk) { ended.push(Buffer.from(chunk)); return true; },
    end(chunk, encoding, callback) {
      if (typeof chunk === "function") callback = chunk;
      else if (chunk !== undefined && chunk !== null) ended.push(Buffer.from(chunk, typeof encoding === "string" ? encoding : undefined));
      if (typeof callback === "function") callback();
      return this;
    },
    removeHeader(name) { headers.delete(String(name).toLowerCase()); },
    setHeader(name, value) { headers.set(String(name).toLowerCase(), value); },
  };
  installBoundedJsonRpcResponseBuffer(res);
  res.write("x".repeat(ACADEMIC_REFRESH_MCP_LIMITS.maxToolResultUtf8Bytes + 1));
  res.end();
  const body = Buffer.concat(ended).toString("utf8");
  assert.equal(res.statusCode, 500);
  assert.equal(JSON.parse(body).error.data.failureCode, "response_limit_exceeded");
  assert.ok(Buffer.byteLength(body, "utf8") < ACADEMIC_REFRESH_MCP_LIMITS.maxToolResultUtf8Bytes);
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

function rawRequest(port, {
  host,
  authorization,
  body,
  contentType = "application/json",
  extraHeaders = {},
}) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: "127.0.0.1",
      port,
      path: "/mcp",
      method: "POST",
      headers: {
        Host: host,
        "content-type": contentType,
        authorization,
        "content-length": Buffer.byteLength(body, "utf8"),
        ...extraHeaders,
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
  const server = createAcademicRefreshHttpServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  return { server, url: "http://127.0.0.1:" + address.port };
}

function close(server) {
  return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
