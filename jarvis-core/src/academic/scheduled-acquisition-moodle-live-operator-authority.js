/** G2-A: independent, signed one-use operator permit; test keys never authorize live I/O. */
import { generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";
import { canonicalJson, sha256 } from "../canonical.js";

export const G2A_PERMIT_VERSION = "t4a1-g2a-operator-permit-v1";
const PERMIT_KEYS = ["version","issuer","approvalId","nonce","installationId","databaseIdentity",
  "dbPathHash","journalPathHash","sourceAccount","origin","restPath","siteUrl","userId",
  "unitId","operationId","functionName",
  "credentialRef","credentialGeneration","codeIdentity","configIdentity","policyIdentity",
  "grantRef","runId","runtimeEpoch","notBeforeUnix","expiresAtUnix","maxHttpAttempts","maxOauthAttempts"];
const verifiedPermits = new WeakMap();
const consumedProofs = new WeakSet();
const requireOffline = () => {
  if (process.env.JARVIS_OPERATION_MODE !== "halt" || process.env.JARVIS_ALLOW_NETWORK !== "false") {
    const e = new Error("G2-A operator authority unavailable"); e.code = "g2a_simulation_only"; throw e;
  }
};
function deny() { const e = new Error("G2-A operator permit rejected"); e.code = "g2a_operator_permit_denied"; throw e; }
function exact(value, keys) { return value && Object.getPrototypeOf(value) === Object.prototype &&
  Reflect.ownKeys(value).length === keys.length && keys.every(k => Object.hasOwn(value,k)); }
function validate(payload) {
  if (!exact(payload,PERMIT_KEYS) || payload.version !== G2A_PERMIT_VERSION || payload.issuer !== "G2A_EPHEMERAL_TEST_ISSUER" ||
    payload.maxHttpAttempts !== 1 || payload.maxOauthAttempts !== 0 ||
    payload.origin !== "https://moodle.invalid" || payload.restPath !== "/webservice/rest/server.php" ||
    payload.siteUrl !== payload.origin || payload.unitId !== "moodle:capabilities" ||
    payload.operationId !== "moodle.capabilities.read" ||
    payload.functionName !== "core_webservice_get_site_info" ||
    payload.sourceAccount !== "emokymai.vu.lt" || payload.userId !== 17 ||
    !Number.isSafeInteger(payload.notBeforeUnix) || !Number.isSafeInteger(payload.expiresAtUnix) ||
    payload.expiresAtUnix <= payload.notBeforeUnix || payload.expiresAtUnix-payload.notBeforeUnix > 120 ||
    !/^[a-f0-9]{64}$/.test(payload.nonce) ||
    !/^[a-f0-9]{64}$/.test(payload.dbPathHash) || !/^[a-f0-9]{64}$/.test(payload.journalPathHash) ||
    !PERMIT_KEYS.filter(k => !["version","userId","notBeforeUnix","expiresAtUnix","maxHttpAttempts","maxOauthAttempts"].includes(k))
      .every(k => typeof payload[k] === "string" && payload[k].length>0 && payload[k].length<=160)) deny();
  return payload;
}
/** Test keypair is created inside this module, inaccessible to callers. No production trust anchor exists. */
export function createEphemeralG2AOperatorTestIssuer() {
  requireOffline();
  const {privateKey,publicKey} = generateKeyPairSync("ed25519");
  const issuer = Object.freeze({
    issue(fields) {
      requireOffline();
      if (!fields || Object.getPrototypeOf(fields) !== Object.prototype ||
        Reflect.ownKeys(fields).some(k => !PERMIT_KEYS.includes(k) || k === "nonce" || k === "issuer" || k === "version")) deny();
      const payload=validate({version:G2A_PERMIT_VERSION,issuer:"G2A_EPHEMERAL_TEST_ISSUER",
        ...fields,nonce:randomBytes(32).toString("hex")});
      return Object.freeze({payload:Object.freeze({...payload}),signature:sign(null,Buffer.from(canonicalJson(payload)),privateKey).toString("base64url")});
    },
    verify(envelope, nowUnix=Math.floor(Date.now()/1000)) {
      requireOffline();
      if (!exact(envelope,["payload","signature"]) || typeof envelope.signature !== "string" ||
        !/^[A-Za-z0-9_-]{86}$/.test(envelope.signature)) deny();
      const payload=validate(envelope.payload);
      if (!Number.isSafeInteger(nowUnix) || nowUnix < payload.notBeforeUnix || nowUnix >= payload.expiresAtUnix ||
        !verify(null,Buffer.from(canonicalJson(payload)),publicKey,Buffer.from(envelope.signature,"base64url"))) deny();
      const proof=Object.freeze(Object.create(null));
      verifiedPermits.set(proof,Object.freeze({payload:Object.freeze({...payload}),
        permitDigest:sha256({payload,signature:envelope.signature}),simulationOnly:true}));
      return proof;
    },
  });
  return issuer;
}
/** Only this private WeakMap can return signed proof data, never a caller-built object. */
export function consumeVerifiedG2AOperatorProof(proof) {
  requireOffline();
  if (!verifiedPermits.has(proof) || consumedProofs.has(proof)) deny();
  consumedProofs.add(proof);
  return verifiedPermits.get(proof);
}
export function inspectVerifiedG2AOperatorProof(proof) {
  requireOffline();
  const record=verifiedPermits.get(proof);
  if (!record || consumedProofs.has(proof)) deny();
  return record;
}
/** Explicitly non-activatable; operator-controlled production key/trust-anchor is absent in G2-A. */
export function openProductionG2AOperatorAuthority() { deny(); }
