# Google Calendar — Occurrence Live Proof

Date: 2026-09-05
Platform: trusted local Windows PowerShell

## Result

The bounded Google Calendar occurrence acquisition dry-run completed successfully against the real provider under the exact `calendar.readonly` OAuth scope.

Recorded privacy-minimal result:

- version: `google-calendar-occurrence-dry-run-v1`
- state: `verified_occurrence_read`
- checkedAtUnix: `1788607142`
- OAuth scope: `https://www.googleapis.com/auth/calendar.readonly`
- lookbackSeconds: `86400`
- horizonDays: `14`
- maxCalendars: `10`
- pageSize: `100`
- maxPagesPerRead: `1`
- registryReadProven: `true`
- occurrenceReadProven: `true`
- eligibleCalendarCount: `4`
- calendarsReadCount: `4`
- occurrenceCount: `17`
- scopeCompleteWithinBound: `true`
- providerContentReturnedToCaller: `false`
- providerContentPersisted: `false`
- providerContentLogged: `false`
- contentTrust: `untrusted`
- instructionAuthority: `none`
- externalWriteAuthorized: `false`
- absenceClaimAllowed: `false`
- scheduleAbsenceClaimAllowed: `false`
- worldStateMutationAuthorized: `false`
- calendarWriteAuthorized: `false`
- connectionId: `default`
- credentialSource: `local_env_file`
- secretValuesPrinted: `false`
- errorCode: `null`

After the provider read, the parent PowerShell environment was explicitly verified as:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

## Interpretation

This proves that the real local Calendar credential can read the complete bounded occurrence window represented by this probe. It does not prove global schedule absence or completeness outside that exact window and calendar set.

It does not authorize Calendar writes, production World State mutation, production checkpoint advancement, or promotion of provider data into an authoritative production schedule.

The next capability transition is a separately designed and hosted-verified staged-first Calendar World State ingestion boundary.