import { buildLocalCalendarReadModel } from "./calendar-read-model.js";
import { buildLocalAcademicReadModel } from "./local-read-model.js";
import { buildAcademicMorningShadowBrief } from "./morning-shadow-brief.js";

export function buildLocalMorningShadowReadModel({
  store,
  moodleAccount,
  calendarAccount = null,
  nowUnix,
  horizonDays = 14,
  calendarRoleOverrides = {},
} = {}) {
  if (!store) throw new TypeError("store is required");
  if (!moodleAccount || typeof moodleAccount !== "string") throw new TypeError("moodleAccount is required");
  if (calendarAccount !== null && (typeof calendarAccount !== "string" || calendarAccount.length === 0)) {
    throw new TypeError("calendarAccount must be a non-empty string or null");
  }
  if (!Number.isInteger(nowUnix) || nowUnix < 0) throw new TypeError("nowUnix must be a non-negative integer");
  if (!Number.isInteger(horizonDays) || horizonDays < 1 || horizonDays > 90) {
    throw new RangeError("horizonDays must be between 1 and 90");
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

  const morning = buildAcademicMorningShadowBrief({
    academicBrief: academic.brief,
    calendarSchedule: calendar?.schedule || null,
    calendarReferenceSchedule: calendar?.referenceSchedule || null,
    calendarFreshness: calendar?.freshness || null,
    calendarLimitations: calendar?.limitations || [],
    calendarRolePolicyId: calendar?.calendarRolePolicyId || null,
    calendarRoles: calendar?.calendarRoles || [],
  });

  return Object.freeze({
    version: "morning-shadow-read-model-v1",
    generatedAtUnix: nowUnix,
    horizonDays,
    moodleAccount,
    calendarAccount,
    academic,
    calendar,
    morning,
  });
}
