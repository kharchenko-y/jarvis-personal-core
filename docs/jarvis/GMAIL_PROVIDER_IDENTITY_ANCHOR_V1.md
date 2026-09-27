# Gmail Provider Identity Anchor v1

Status: **RATIFIED FOR OFFLINE IMPLEMENTATION**

Date: **2026-09-27**

Stacked base:

`feature/gmail-source-identity-foundation-v1@0742c89c850942961842ec6b41e4489415d9db2e`

Authorized implementation branch:

`feature/gmail-provider-anchor-v1`

## 1. Purpose

Gmail Source Identity Foundation v1 established that:

- `sourceAccount = gmail.<24hex>` is a credential-instance identity;
- `logicalSourceId = gsrc.<32hex>` is Jarvis-local logical identity;
- a credential generation cannot become active without a trusted provider identity anchor;
- legacy retirement is not Gmail mailbox lineage.

This package supplies the missing **provider identity proof and anchor construction mechanism**.

It must prove, for one exact Gmail OAuth credential instance, that a short-lived Google user access token:

1. belongs to the expected OAuth client;
2. carries exactly the admitted Gmail read-only scope;
3. identifies an immutable Google user subject;
4. is currently valid;
5. was obtained from the exact credential instance whose `sourceAccount` is being anchored.

It then pseudonymizes the provider subject with a dedicated local HMAC key and returns the exact bounded `gmail-provider-identity-anchor-v1` object required by the foundation.

This package does **not** perform OAuth authorization-code bootstrap, write credential files, enroll a source, mutate World State, enable rebind, migrate receipts, or activate Academic Refresh.

## 2. Provider evidence basis

The fixed provider introspection endpoint is:

`https://oauth2.googleapis.com/tokeninfo`

Jarvis uses the access-token information response only as a bounded identity proof.

For a user access token, the admitted proof fields are:

- `sub`: immutable authenticated Google principal identifier;
- `scope`: granted OAuth scope set;
- `azp`: authorized OAuth client;
- `aud`: token audience;
- `exp`: access-token expiry;
- `expires_in`: remaining lifetime consistency evidence.

Other provider fields, including email, are ignored and must never become durable anchor material.

### Transport

The token-info request must be:

- method: `POST`;
- exact URL: `https://oauth2.googleapis.com/tokeninfo`;
- `Authorization: Bearer <accessToken>`;
- no access token in URL, query string, request body, logs or errors;
- redirects rejected;
- finite timeout;
- no automatic retry;
- bounded JSON response bytes.

The implementation must use injectable `fetchImpl` for synthetic/offline tests.

## 3. Exact credential binding

The proof orchestration receives exactly:

- `connectionId`;
- `clientId`;
- `clientSecret`;
- `refreshToken`;
- `instanceId`;
- `logicalSourceId`;
- dedicated provider-anchor HMAC key;
- clock/test dependencies.

It must first call the existing:

`deriveGmailCredentialSourceAccount({ connectionId, clientId, refreshToken })`

without changing that implementation.

The access token submitted for introspection must be obtained by the existing Google OAuth refresh-token path from the **same exact**:

- `clientId`;
- `clientSecret`;
- `refreshToken`.

The high-level proof API must not accept an arbitrary caller-supplied access token in production mode.

Synthetic tests may inject the token-provider/fetch dependency, but the production orchestration must bind credential derivation, access-token acquisition and introspection in one call.

## 4. Exact client proof

The token-info response must contain:

`azp === expected clientId`

and:

`aud === expected clientId`

for v1.

Missing, malformed or mismatched values fail closed.

Jarvis does not infer client continuity from Google Cloud project membership.

If real provider evidence later demonstrates a legitimate Gmail desktop flow in which `aud` differs while `azp` is exact, that requires a new reviewed contract change. It must not be silently loosened.

No raw client ID is stored in the resulting provider anchor.

## 5. Exact scope proof

The only admitted scope is:

`https://www.googleapis.com/auth/gmail.readonly`

The introspection response must contain a non-empty `scope` string.

After bounded parsing and duplicate rejection, the exact set must equal:

`{ https://www.googleapis.com/auth/gmail.readonly }`

No additional scopes are accepted, including:

- `openid`;
- `email`;
- `profile`;
- Gmail modify/send scopes;
- any other Google scope.

Missing scope fails closed.

Do not reuse the OAuth exchange fallback that assumes gmail.readonly when a token response omits scope. Provider identity proof requires explicit introspection evidence.

The durable anchor uses exactly:

`scopeSetId = "gmail-readonly-v1"`

## 6. Immutable provider subject

`sub` is required.

It must be:

- a string;
- non-empty;
- UTF-8 bounded to at most 256 bytes;
- free of NUL/CR/LF/control ambiguity.

Jarvis must not use as mailbox identity:

- email;
- Gmail profile emailAddress;
- historyId;
- message identifiers;
- message contents;
- account display names;
- connectionId;
- clientId;
- operator intent.

If `sub` is absent or malformed:

`gmail_provider_subject_unavailable`

The proof fails closed.

## 7. Access-token validity

The provider response must contain finite integer:

- `exp`;
- `expires_in`.

Rules at proof time `nowUnix`:

- `exp > nowUnix`;
- `expires_in > 0`;
- `expires_in <= 7200`;
- `abs((exp - nowUnix) - expires_in) <= 120`.

This bounded tolerance accounts for request/clock transit without accepting materially inconsistent validity evidence.

The resulting anchor uses:

- `verifiedAtUnix = nowUnix`;
- `validUntilUnix = exp`.

The foundation separately requires:

`verifiedAtUnix <= activatedAtUnix <= validUntilUnix`

so an anchor that expires before later enrollment cannot authorize activation.

## 8. Dedicated keyed subject pseudonym

Raw Google `sub` must never leave the proof function.

The subject pseudonym format is exactly:

`hmac-sha256:<64 lowercase hex>`

It is computed using a dedicated 32-byte high-entropy local key.

The canonical HMAC message is the UTF-8 concatenation:

`jarvis:gmail-provider-subject:v1\0<instanceId>\0<logicalSourceId>\0google-oauth2\0<sub>`

using HMAC-SHA256.

Consequences:

- same Google subject + same logicalSourceId + same anchor key => stable digest across credential generations;
- different logicalSourceId => different digest even for the same Google account;
- raw `sub` is not recoverable from World State;
- digest equality across unrelated logical sources is intentionally unavailable.

The HMAC key:

- is not OAuth credential material;
- must not be derived from refreshToken, clientSecret or accessToken;
- must not be stored in World State;
- must not be returned by the proof API;
- must not appear in logs/errors;
- must be stable across future rotations of one logical source.

This package validates/uses caller-supplied 32-byte key material but does not yet own persistent key-file creation or operator key recovery. Persistent key custody is an explicit prerequisite of the later live enrollment package.

## 9. Anchor key identifier

`anchorKeyId` is a non-secret identifier for the HMAC key version.

Canonical form:

`gmail-anchor-key.<16 lowercase hex>`

It is derived as:

SHA-256 over:

`jarvis:gmail-provider-anchor-key-id:v1\0<raw 32-byte key>`

then the first 16 lowercase hex characters.

This is safe only because the input key is required to have 256 bits of random entropy.

The raw key is never persisted with the anchor.

## 10. Client binding identifier

`clientBindingId` is:

`sha256:<64 lowercase hex>`

Digest input:

`jarvis:gmail-provider-client-binding:v1\0<clientId>`

The raw client ID does not need to enter World State.

The proof must still compare provider `azp` and `aud` against the raw expected clientId before constructing this digest.

## 11. Trusted attestation reference

`attestationRef` is an audit correlation digest, not an independent signature.

Format:

`sha256:<64 lowercase hex>`

It is SHA-256 of canonical JSON containing exactly:

- `version = "gmail-provider-identity-attestation-v1"`;
- `proofMethodVersion`;
- `sourceAccount`;
- `subjectDigest`;
- `anchorKeyId`;
- `clientBindingId`;
- `scopeSetId`;
- `verifiedAtUnix`;
- `validUntilUnix`;
- `provider = "google-oauth2"`;
- `transport = "tokeninfo-post-bearer-v1"`.

It contains no raw subject, email, token, client secret, refresh token or client ID.

## 12. Proof method version

The exact v1 value is:

`google-oauth2-tokeninfo-post-bearer-v1`

The resulting anchor therefore has:

- `version = "gmail-provider-identity-anchor-v1"`;
- `proofMethodVersion = "google-oauth2-tokeninfo-post-bearer-v1"`;
- keyed `subjectDigest`;
- `anchorKeyId`;
- exact credential-instance `sourceAccount`;
- `clientBindingId`;
- `scopeSetId = "gmail-readonly-v1"`;
- `verifiedAtUnix`;
- `validUntilUnix`;
- `attestationRef`.

The final anchor must pass the existing foundation:

`validateGmailProviderAnchor(anchor, { expectedSourceAccount })`

before it is returned.

## 13. Token-info response bounds

Use explicit finite bounds.

v1:

- maximum response body: 16 KiB;
- timeout: configurable for tests, default 15 seconds, admitted 1..30000 ms;
- retries: zero;
- maximum scope entries after splitting: 16;
- maximum individual scope UTF-8 bytes: 256;
- maximum `sub` UTF-8 bytes: 256;
- maximum `aud` UTF-8 bytes: 512;
- maximum `azp` UTF-8 bytes: 512;
- numeric expiry values must be safe integers;
- no prefix/truncation success.

Oversize or malformed response fails closed.

## 14. Provider-response parsing

Provider response may contain additional Google fields.

Jarvis must ignore rather than persist:

- `email`;
- `email_verified`;
- `access_type`;
- unknown extra fields.

But the response must be a JSON object and the six required v1 fields:

- `sub`;
- `scope`;
- `azp`;
- `aud`;
- `exp`;
- `expires_in`

must each satisfy this contract.

No provider response object is returned to the caller.

## 15. Error semantics

Required bounded error codes include:

- `gmail_provider_identity_invalid_response`
- `gmail_provider_identity_response_too_large`
- `gmail_provider_identity_timeout`
- `gmail_provider_identity_network_error`
- `gmail_provider_identity_authentication_required`
- `gmail_provider_identity_permission_denied`
- `gmail_provider_identity_rate_limited`
- `gmail_provider_identity_provider_unavailable`
- `gmail_provider_subject_unavailable`
- `gmail_provider_client_mismatch`
- `gmail_provider_scope_mismatch`
- `gmail_provider_token_expired`
- `gmail_provider_token_validity_incoherent`
- `gmail_provider_anchor_key_invalid`

Errors may identify the stage/reason code but must not include:

- tokeninfo body;
- raw `sub`;
- email;
- access token;
- refresh token;
- client secret;
- authorization code;
- HMAC key.

No fallback succeeds after any proof failure.

## 16. Secret sanitization

Synthetic privacy canaries must prove absence from:

- successful proof result;
- returned anchor;
- thrown error name/code/message;
- captured logs if any logger is admitted;
- request URL;
- request body;
- serialized attestation material.

The only request location allowed for the access token is the in-memory HTTP Authorization header.

Tests may inspect the injected fetch request to verify this property, but must not log the canary token.

## 17. Required implementation package

Expected new files:

- `jarvis-core/src/connectors/google-access-token-introspection.js`
- `jarvis-core/src/academic/gmail-provider-identity-anchor.js`
- `jarvis-core/test/google-access-token-introspection.test.js`
- `jarvis-core/test/gmail-provider-identity-anchor.test.js`

No existing runtime file should be modified in the first implementation pass.

If an existing-file modification proves necessary, stop with `BLOCKED_BEFORE_WRITE` and return the exact reason.

## 18. Connector module contract

`google-access-token-introspection.js` owns only the fixed tokeninfo HTTP exchange and response normalization.

Expected API direction:

`introspectGoogleUserAccessToken({ accessToken, fetchImpl, timeoutMs, nowUnix })`

It returns a frozen privacy-minimal normalized object containing only:

- `subject` (ephemeral in-memory only);
- `scopeSet`;
- `authorizedParty`;
- `audience`;
- `expiresAtUnix`;
- `expiresInSeconds`.

This normalized object must never be durable by itself.

No Gmail API call is made.

## 19. Anchor module contract

`gmail-provider-identity-anchor.js` owns:

- exact credential-source derivation;
- access-token acquisition from the same exact credential tuple;
- tokeninfo proof validation;
- HMAC subject pseudonymization;
- client binding digest;
- key identifier;
- attestationRef;
- final foundation-anchor validation.

Expected high-level API direction:

`proveGmailProviderIdentityAnchor({...})`

Production path must not accept a pre-supplied access token.

For synthetic tests, dependency injection may provide an access-token-provider factory and introspection function.

The returned object must contain only:

- `sourceAccount`;
- `anchor`;
- bounded proof metadata such as `providerIdentityVerified=true`, `scopeVerified=true`, `clientVerified=true`.

It must not return raw subject/token/credential material.

## 20. No persistence in this package

This package does not:

- write the anchor to World State;
- mutate the Gmail source identity registry;
- create logicalSourceId;
- create or persist the HMAC key;
- update `gmail-readonly.env`;
- perform OAuth authorization-code bootstrap;
- activate a new Gmail source;
- retire the legacy source;
- modify Academic Refresh binding.

It only provides a bounded proof primitive for a separately approved enrollment transaction.

## 21. Required test matrix

### Tokeninfo transport

Prove:

- exact fixed endpoint;
- POST only;
- access token in Authorization Bearer header;
- no token in URL;
- no token in body;
- redirect mode rejects redirects;
- timeout bounded;
- response size exactly at boundary accepted;
- one byte above rejected;
- malformed JSON rejected;
- non-object JSON rejected;
- 400/401 mapped to authentication_required;
- 403 mapped to permission_denied;
- 429 mapped to rate_limited;
- 5xx mapped to provider_unavailable;
- network error mapped safely;
- timeout mapped safely;
- no retry.

### Provider evidence

Prove:

- exact Gmail readonly scope accepted;
- missing scope rejected;
- extra scope rejected;
- duplicate scope rejected;
- missing sub rejected;
- malformed/oversize sub rejected;
- exact azp/aud client admitted;
- wrong azp rejected;
- wrong aud rejected;
- missing azp/aud rejected;
- expired token rejected;
- zero/negative expires_in rejected;
- excessive expires_in rejected;
- exp/expires_in disagreement beyond tolerance rejected;
- exact tolerance boundary admitted.

### Anchor cryptography

Prove:

- exactly 32-byte key required;
- 31/33-byte keys rejected;
- subjectDigest exact `hmac-sha256:<64hex>`;
- deterministic for same key/instance/logicalSource/sub;
- different subject changes digest;
- different logicalSourceId changes digest;
- different instanceId changes digest;
- different key changes digest;
- key id deterministic and bounded;
- clientBindingId deterministic and domain-separated;
- attestationRef deterministic over privacy-minimal attestation.

### Credential binding

Prove:

- existing `deriveGmailCredentialSourceAccount` result is used;
- change connectionId changes sourceAccount;
- change clientId changes sourceAccount;
- change refreshToken changes sourceAccount;
- access-token provider receives the exact same clientId/clientSecret/refreshToken used by proof input;
- production high-level API has no accessToken input path.

### Privacy

Use unique canaries for:

- raw provider subject;
- email;
- access token;
- refresh token;
- client secret;
- HMAC key encoding.

Prove none appear in:

- successful returned result;
- anchor serialization;
- attestation material;
- error messages;
- request URL/body.

### Foundation compatibility

Prove every successful anchor passes:

`validateGmailProviderAnchor(...)`

from Gmail Source Identity Foundation v1.

No test may claim live Google identity availability.

## 22. Offline verification

Initial development is synthetic/offline only.

Do not use real credentials.

Do not call Google.

Do not run OAuth.

Do not mutate production World State.

Focused tests first:

`node --test jarvis-core/test/google-access-token-introspection.test.js jarvis-core/test/gmail-provider-identity-anchor.test.js`

Then full local:

`npm.cmd run verify`

when a real checkout is available.

## 23. Separate live proof gate

After implementation, static review and full local verification, Main HQ may authorize one bounded live provider identity probe.

That future probe must:

- use an explicitly selected credential file;
- obtain one short-lived access token from the exact credential;
- perform one tokeninfo request;
- print only bounded booleans/reason codes/digests;
- never print raw `sub`, email or credentials;
- perform no Gmail content API read;
- perform no World State mutation;
- perform no credential-file overwrite;
- perform no automatic retry.

A successful live tokeninfo proof does not by itself authorize enrollment.

## 24. Package completion criteria

Provider Identity Anchor v1 is complete only when:

- focused synthetic tests pass;
- full local verify passes;
- no existing runtime files were modified without explicit expansion;
- credential-source binding remains unchanged;
- exact gmail.readonly is preserved;
- final anchor passes foundation validation;
- privacy canaries pass;
- no provider call occurred during development verification;
- no OAuth occurred;
- no World State mutation occurred;
- rebind remains disabled;
- no hosted Actions are required merely to develop the package.

The next package after this is **Gmail New-Source Enrollment v1**.
