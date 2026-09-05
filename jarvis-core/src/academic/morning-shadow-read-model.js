import { buildCalendarAcademicCorrelation } from "./calendar-academic-correlation.js";
import { buildLocalCalendarReadModel } from "./calendar-read-model.js";
import { buildLocalAcademicReadModel } from "./local-read-model.js";
import { buildLocalManualCommitmentsReadModel } from "./manual-commitments-read-model.js";
import { buildAcademicMorningShadowBrief } from "./morning-shadow-brief.js";
import { buildMorningSourceHealth } from "./morning-source-health.js";
import {
  sourceHealthInputFromAcademicReadModel,
  sourceHealthInputFromCalendarReadModel,
  sourceHealthInputFromManualReadModel,
} from "./morning-source-health-inputs.js";

export function buildLocalMorningShadowReadModel({
  store,
  moodleAccount,
  calendarAccount = null,
  manualAccount = null,
  nowUnix,
  horizonDays = 14,
  calendarRoleOverrides = {},
  calendarAcademicExplicitLinks = {},
} = {}) {
  if (!store) throw new TypeError("store is required");
  if (!moodleAccount || typeof moodleAccount !== "string") throw new TypeError("moodleAccount is required");
  if (calendarAccount !== null && (typeof calendarAccount !== "string" || calendarAccount.length === 0)) {
    throw new TypeError("calendarAccount must be a non-empty string or null");
  }
  if (manualAccount !== null && (typeof manualAccount !== "string" || manualAccount.length === 0)) {
    throw new TypeError("manualAccount must be a non-empty string or null");
  }
  if (!Number.isInteger(nowUnix) || nowUnix < 0) throw new TypeError("nowUnix must be a non-negative integer");
  if (!Number.isInteger(horizonDays) || horizonDays < 1 || horizonDays > 90) {
    throw new RangeError("horizonDays must be between 1 and 90");
  }
  if (!calendarAcademicExplicitLinks || typeof calendarAcademicExplicitLinks !== "object" || Array.isArray(calendarAcademicExplicitLinks)) {
    throw new TypeError("calendarAcademicExplicitLinks must be an object");
  }

  const academic = buildLocalAcademicReadModel({
    store,
    account: moodleAccount,
    nowUnix,
    horizonDays,
  });
  const calendar = calendarAccount === null
    ? null
    : buildLocalCalendarReadModel({
        store,
        account: calendarAccount,
        nowUnix,
        horizonDays,
        roleOverrides: calendarRoleOverrides,
      });
  const manual = manualAccount === null
    ? null
    : buildLocalManualCommitmentsReadModel({
        store,
        account: manualAccount,
        nowUnix,
      });
  const crossSourceAcademic = calendar === null
    ? null
    : buildCalendarAcademicCorrelation({
        academicBrief: academic.brief,
        calendar,
        manual,
        nowUnix,
        explicitLinks: calendarAcademicExplicitLinks,
      });

  const sourceHealth = buildMorningSourceHealth({
    nowUnix,
    moodle: sourceHealthInputFromAcademicReadModel(academic),
    gmail: null,
    calendar: sourceHealthInputFromCalendarReadModel(calendar),
    manual: sourceHealthInputFromManualReadModel(manual, nowUnix),
  });

  const morning = buildAcademicMorningShadowBrief({
    academicBrief: academic.brief,
    calendarSchedule: calendar?.schedule || null,
    calendarReferenceSchedule: calendar?.referenceSchedule || null,
    calendarFreshness: calendar?.freshness || null,
    calendarLimitations: calendar?.limitations || [],
    calendarRolePolicyId: calendar?.calendarRolePolicyId || null,
    calendarRoles: calendar?.calendarRoles || [],
    manualCommitmentView: manual,
    crossSourceAcademic,
    sourceHealth,
  });

  return Object.freeze({
    version: "morning-shadow-read-model-v4",
    generatedAtUnix: nowUnix,
    horizonDays,
    moodleAccount,
    calendarAccount,
    manualAccount,
    academic,
    calendar,
    manual,
    crossSourceAcademic,
    sourceHealth,
    morning,
  });
}
