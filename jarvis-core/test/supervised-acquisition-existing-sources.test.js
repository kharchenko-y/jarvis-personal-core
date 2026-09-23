import assert from "node:assert/strict";
import fs from "node:fs";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildCurrentAcademicAcquisitionPlan,
  createExistingAcademicSourceOperations,
} from "../src/academic/supervised-acquisition-existing-sources.js";
import {
  buildSupervisedAcademicAcquisitionPlan,
  createSupervisedAcquisitionAuthority,
  runSupervisedAcademicAcquisitionCycle,
} from "../src/academic/supervised-acquisition-cycle.js";
import {
  verifyGmailReadonlyStageAfterExecution,
} from "../src/academic/gmail-readonly-stage.js";
import { runGmailReadonlyStagedLive } from "../src/academic/gmail-readonly-staged-live.js";
import { verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";
import { inspectWorldStateAccess } from "../src/world-state-access-ownership.js";

const NOW = 1_800_200_000;
const logger = Object.freeze({ info() {}, warn() {}, error() {} });
const gmailFixture = JSON.parse(await readFile(
  new URL("./fixtures/gmail-readonly-hostile.json", import.meta.url),
  "utf8",
));

test("current acquisition planning keeps unavailable/uninitialized sources due and groups Calendar", (t) => {
  const fixture = createFixture(t, "plan");
  const planned = buildCurrentAcademicAcquisitionPlan({
    dbPath: fixture.dbPath,
    moodleAccount: "emokymai.vu.lt",
    calendarAccount: "default",
    gmailAccount: "default",
    nowUnix: NOW,
  });

  assert.equal(planned.initialReplayDigest, fixture.digest);
  assert.match(planned.initialDurableFingerprint, /^[a-f0-9]{64}$/);
  assert.deepEqual(planned.plan.sources[0].sourceKeys, [
    "courses",
    "assignments",
    "submissions",
    "quizzes",
    "capabilities",
    "activityCompletion",
    "announcements",
    "courseUpdates",
  ]);
  assert.deepEqual(planned.plan.sources[1].scopes, [
    "calendar_registry",
    "calendar_occurrences",
  ]);
  assert.deepEqual(planned.plan.sources[2].scopes, ["academic_mail_receipts"]);
  assert.equal(planned.evidence.calendar.groupedRefreshDue, true);
  assert.equal(planned.evidence.gmail.due, true);
  assert.equal(
    Object.values(planned.evidence.moodle).every((entry) => entry.due === true),
    true,
  );
});

test("existing Moodle binding performs owner-authorized in-place ingestion and returns actual successor", async (t) => {
  const fixture = createFixture(t, "moodle");
  const operations = createExistingAcademicSourceOperations({
    moodle: {
      account: "emokymai.vu.lt",
      logger,
      client: {
        async listCourses() {
          return [{
            id: 101,
            fullname: "Information Systems",
            shortname: "IS",
            startdate: NOW - 10_000,
            enddate: NOW + 100_000,
            enablecompletion: 1,
          }];
        },
      },
    },
  });
  const plan = buildSupervisedAcademicAcquisitionPlan({
    moodleRefreshSources: ["courses"],
  });

  const result = await runSupervisedAcademicAcquisitionCycle({
    dbPath: fixture.dbPath,
    cycleId: "existing-moodle-cycle",
    executionAuthority: createSupervisedAcquisitionAuthority({ approved: true }),
    initialReplayDigest: fixture.digest,
    plan,
    operations,
    nowUnix: NOW,
    publicationMaxWaitMs: 0,
  });

  assert.equal(result.status, "completed");
  assert.equal(result.outcomes[0].source, "moodle");
  assert.equal(result.outcomes[0].status, "verified");
  assert.notEqual(result.finalReplayDigest, fixture.digest);
  assert.equal(result.finalReplayDigest, verifyReplay(fixture.dbPath).actualDigest);
  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner, null);

  const store = openStore(fixture.dbPath);
  try {
    assert.equal(
      store.getProjectionScope({
        sourceType: "vu_moodle",
        sourceAccount: "emokymai.vu.lt",
        scope: "active_courses",
      }).status,
      "verified",
    );
    assert.equal(
      store.getCurrentEntities({
        sourceType: "vu_moodle",
        sourceAccount: "emokymai.vu.lt",
        scope: "active_courses",
        entityType: "academic_course",
      }).length,
      1,
    );
  } finally {
    store.close();
  }
});

test("existing Calendar binding stages from the owned latest base and publishes through coordinator barrier", async (t) => {
  const fixture = createFixture(t, "calendar");
  let clientOptions = null;
  const operations = createExistingAcademicSourceOperations({
    artifactRoot: fixture.dir,
    createArtifactId: () => "calendar-artifact-1",
    calendar: {
      account: "default",
      logger,
      createClient(options) {
        clientOptions = options;
        return {
          async listCalendars() {
            return {
              items: [{
                id: "primary",
                summary: "Primary",
                timeZone: "Europe/Vilnius",
                primary: true,
                accessRole: "owner",
              }],
            };
          },
          async listOccurrences() {
            return {
              items: [{
                id: "event-one",
                status: "confirmed",
                summary: "Seminar",
                location: "Room 101",
                start: { dateTime: "2027-01-16T10:00:00+02:00", timeZone: "Europe/Vilnius" },
                end: { dateTime: "2027-01-16T11:00:00+02:00", timeZone: "Europe/Vilnius" },
              }],
            };
          },
        };
      },
    },
  });
  const plan = buildSupervisedAcademicAcquisitionPlan({
    calendarOccurrencesDue: true,
  });

  const result = await runSupervisedAcademicAcquisitionCycle({
    dbPath: fixture.dbPath,
    cycleId: "existing-calendar-cycle",
    executionAuthority: createSupervisedAcquisitionAuthority({ approved: true }),
    initialReplayDigest: fixture.digest,
    plan,
    operations,
    nowUnix: NOW,
    publicationMaxWaitMs: 0,
  });

  assert.equal(result.status, "completed");
  assert.deepEqual(clientOptions, { maxPages: 1 });
  assert.equal(result.outcomes[1].source, "calendar");
  assert.equal(result.outcomes[1].status, "verified");
  assert.equal(result.outcomes[1].phase, "publication_complete");
  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner, null);
  assert.equal(inspectWorldStateAccess(fixture.dbPath).publication, null);

  const store = openStore(fixture.dbPath);
  try {
    assert.equal(store.getProjectionScope({
      sourceType: "google_calendar",
      sourceAccount: "default",
      scope: "calendar_registry",
    }).status, "verified");
    assert.equal(store.getProjectionScope({
      sourceType: "google_calendar",
      sourceAccount: "default",
      scope: "calendar_occurrences",
    }).status, "verified");
  } finally {
    store.close();
  }
});

test("existing Gmail binding preserves fixed stage gate and succeeds under the coordinator publication barrier", async (t) => {
  const fixture = createFixture(t, "gmail");
  const credentialFile = path.join(fixture.dir, "gmail.env");
  fs.writeFileSync(credentialFile, "# synthetic test credential path only\n");
  const controlledClient = {
    async listMessages() {
      return { messages: [{ id: gmailFixture.id, threadId: gmailFixture.threadId }] };
    },
    async getMessage({ id }) {
      assert.equal(id, gmailFixture.id);
      return structuredClone(gmailFixture);
    },
  };

  const operations = createExistingAcademicSourceOperations({
    artifactRoot: fixture.dir,
    createArtifactId: () => "gmail-artifact-1",
    gmail: {
      account: "default",
      envFile: credentialFile,
      lookbackDays: 7,
      executeLive: async ({ stagePath, manifestPath, lookbackDays }) => {
        const live = await runGmailReadonlyStagedLive({
          stagePath,
          manifestPath,
          sourceAccount: "default",
          client: controlledClient,
          logger,
          lookbackDays,
        });
        return Object.freeze({ ...live, secretValuesPrinted: false });
      },
      executeVerifier: ({ stagePath, manifestPath }) => {
        const verified = verifyGmailReadonlyStageAfterExecution({
          stagePath,
          manifestPath,
          account: "default",
        });
        return Object.freeze({ ...verified, sourceAccount: "default" });
      },
    },
  });
  const plan = buildSupervisedAcademicAcquisitionPlan({ gmailDue: true });

  const result = await runSupervisedAcademicAcquisitionCycle({
    dbPath: fixture.dbPath,
    cycleId: "existing-gmail-cycle",
    executionAuthority: createSupervisedAcquisitionAuthority({ approved: true }),
    initialReplayDigest: fixture.digest,
    plan,
    operations,
    nowUnix: NOW,
    publicationMaxWaitMs: 0,
  });

  assert.equal(result.status, "completed");
  assert.equal(result.outcomes[2].source, "gmail");
  assert.equal(result.outcomes[2].status, "verified");
  assert.equal(result.outcomes[2].phase, "publication_complete");
  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner, null);
  assert.equal(inspectWorldStateAccess(fixture.dbPath).publication, null);

  const store = openStore(fixture.dbPath);
  try {
    assert.equal(store.getProjectionScope({
      sourceType: "gmail",
      sourceAccount: "default",
      scope: "academic_mail_receipts",
    }).status, "verified");
    assert.equal(store.getCurrentEntities({
      sourceType: "gmail",
      sourceAccount: "default",
      scope: "academic_mail_receipts",
    }).length >= 1, true);
  } finally {
    store.close();
  }
});

function createFixture(t, label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jarvis-acq1bb-${label}-`));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir, "world-state.sqlite");
  const store = openStore(dbPath);
  store.close();
  const replay = verifyReplay(dbPath);
  assert.equal(replay.matched, true);
  return { dir, dbPath, digest: replay.actualDigest };
}
