import assert from "node:assert/strict";
import test from "node:test";
import { ConfigurationError, loadConfig } from "../src/config.js";

test("configuration defaults fail closed", () => {
  const config = loadConfig({}, { cwd: "/tmp/jarvis-config" });
  assert.equal(config.operationMode, "halt");
  assert.equal(config.allowNetwork, false);
});

test("unknown Jarvis configuration is rejected", () => {
  assert.throws(
    () => loadConfig({ JARVIS_MAGIC_OVERRIDE: "true" }),
    (error) => error instanceof ConfigurationError && error.code === "configuration_error",
  );
});

test("invalid operation mode is rejected", () => {
  assert.throws(() => loadConfig({ JARVIS_OPERATION_MODE: "write" }), ConfigurationError);
});

