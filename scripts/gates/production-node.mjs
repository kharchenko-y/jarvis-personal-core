import { pathToFileURL } from "node:url";

const REQUIRED_MAJOR = 22;
const REQUIRED_MINOR = 23;
const REQUIRED_PATCH = 2;

export function isSupportedProductionNodeVersion(version = process.versions.node) {
  if (typeof version !== "string") return false;
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);
  if (!match) return false;
  const major = Number.parseInt(match[1], 10);
  const minor = Number.parseInt(match[2], 10);
  const patch = Number.parseInt(match[3], 10);
  if (![major, minor, patch].every(Number.isInteger)) return false;
  if (major !== REQUIRED_MAJOR) return false;
  if (minor > REQUIRED_MINOR) return true;
  if (minor < REQUIRED_MINOR) return false;
  return patch >= REQUIRED_PATCH;
}

function emit(record, stream = process.stdout) {
  stream.write(`JARVIS_PRODUCTION_NODE_GATE ${JSON.stringify(record)}\n`);
}

export function runProductionNodeGate({
  version = process.versions.node,
  expectUnsupported = false,
} = {}) {
  const supported = isSupportedProductionNodeVersion(version);

  if (expectUnsupported) {
    if (supported) {
      emit({
        status: "failed",
        code: "unexpected_production_authorized_runtime",
        productionAuthorized: false,
      }, process.stderr);
      return 1;
    }
    emit({
      status: "compatibility_only",
      productionAuthorized: false,
    });
    return 0;
  }

  if (!supported) {
    emit({
      status: "failed",
      code: "production_node_patch_required",
      productionAuthorized: false,
    }, process.stderr);
    return 1;
  }

  emit({
    status: "supported",
    productionAuthorized: true,
  });
  return 0;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--expect-unsupported")) {
    emit({
      status: "failed",
      code: "invalid_gate_arguments",
      productionAuthorized: false,
    }, process.stderr);
    process.exitCode = 1;
    return;
  }
  process.exitCode = runProductionNodeGate({
    expectUnsupported: args[0] === "--expect-unsupported",
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
