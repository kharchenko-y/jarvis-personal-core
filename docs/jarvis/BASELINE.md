# Jarvis Phase 1 Baseline

## Audited artifact

- Archive: `VU-Moodle-Connector-v0.1.0.zip`
- Internal package version: `0.1.12`
- Archive SHA-256: `d2a8c1ad0cccb7325d378107bebaa087aad70f371c9f97dfe3c21a549d5c4f46`
- Baseline Git tag: `connector-v0.1.12-audited`
- Baseline commit: `68a509d`
- Audit result: 45/45 connector tests passed before Phase 1 changes.

The archive name is historical and does not match the internal package version.
The original archive and the audit workspace remain unchanged.

## Restore

To inspect or restore the preserved connector baseline without altering current work:

```powershell
git switch --detach connector-v0.1.12-audited
npm ci --prefix vu-moodle-connector
npm test --prefix vu-moodle-connector
```

Return to ongoing development with `git switch main`.

