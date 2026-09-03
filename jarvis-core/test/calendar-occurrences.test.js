import assert from "node:assert/strict";
import test from "node:test";
import {
  CalendarOccurrenceError,
  calendarOccurrenceTiming,
  isBlockingCalendarOccurrence,
  normalizeGoogleCalendarOccurrence,
} from "../src/academic/calendar-occurrences.js";

const nowUnix = Math.floor(Date.parse("2026-09-04T06:00:00Z") / 1000);

test("normalizes timed occurrence without retaining description or attendee list", () => {
  const occurrence = normalizeGoogleCalendarOccurrence({
    id: "event-1",
    status: "confirmed",
    summary: "Lecture",
    location: "Room 201",
    description: "Long private description that must not be persisted as body.",
    htmlLink: "https://calendar.google.com/event?eid=abc&token=secret",
    start: { dateTime: "2026-09-04T10:00:00+03:00", timeZone: "Europe/Vilnius" },
    end: { dateTime: "2026-09-04T11:30:00+03:00", timeZone: "Europe/Vilnius" },
    updated: "2026-09-03T20:00:00Z",
    attendees: [
      { email: "someone@example.com", responseStatus: "accepted" },
      { email: "user@example.com", self: true, responseStatus: "accepted" },
    ],
    organizer: { email: "teacher@example.com", self: false },
  }, {
    calendarId: "calendar-1",
    calendarName: "University",
  });

  assert.equal(occurrence.summary, "Lecture");
  assert.equal(occurrence.location, "Room 201");
  assert.equal(occurrence.allDay, false);
  assert.equal(occurrence.startsUnix, Math.floor(Date.parse("2026-09-04T07:00:00Z") / 1000));
  assert.equal(occurrence.endsUnix, Math.floor(Date.parse("2026-09-04T08:30:00Z") / 1000));
  assert.equal(occurrence.selfResponseStatus, "accepted");
  assert.equal(occurrence.organizerSelf, false);
  assert.equal(typeof occurrence.descriptionHash, "string");
  assert.equal(Object.hasOwn(occurrence, "description"), false);
  assert.equal(Object.hasOwn(occurrence, "attendees"), false);
  assert.equal(occurrence.htmlLink.includes("token="), false);
});

test("all-day end date remains exclusive and timing uses calendar-local date", () => {
  const upcoming = normalizeGoogleCalendarOccurrence({
    id: "event-upcoming",
    status: "confirmed",
    summary: "Conference",
    start: { date: "2026-09-10" },
    end: { date: "2026-09-12" },
  }, { calendarId: "calendar-1", calendarTimeZone: "Europe/Vilnius" });
  const current = normalizeGoogleCalendarOccurrence({
    id: "event-current",
    status: "confirmed",
    start: { date: "2026-09-04" },
    end: { date: "2026-09-05" },
  }, { calendarId: "calendar-1", calendarTimeZone: "Europe/Vilnius" });
  const ended = normalizeGoogleCalendarOccurrence({
    id: "event-ended",
    status: "confirmed",
    start: { date: "2026-09-03" },
    end: { date: "2026-09-04" },
  }, { calendarId: "calendar-1", calendarTimeZone: "Europe/Vilnius" });

  assert.equal(upcoming.allDay, true);
  assert.equal(upcoming.startDate, "2026-09-10");
  assert.equal(upcoming.endDateExclusive, "2026-09-12");
  assert.equal(upcoming.startsUnix, null);
  assert.equal(upcoming.endsUnix, null);
  assert.equal(calendarOccurrenceTiming(upcoming, nowUnix), "all_day_upcoming");
  assert.equal(calendarOccurrenceTiming(current, nowUnix), "all_day_current");
  assert.equal(calendarOccurrenceTiming(ended, nowUnix), "all_day_ended");
});

test("impossible all-day dates fail closed instead of passing a shape-only regex", () => {
  assert.throws(() => normalizeGoogleCalendarOccurrence({
    id: "event-impossible-date",
    start: { date: "2026-02-30" },
    end: { date: "2026-03-02" },
  }, { calendarId: "calendar-1" }), (error) => {
    assert.equal(error instanceof CalendarOccurrenceError, true);
    assert.equal(error.code, "invalid_calendar_all_day_date");
    return true;
  });
});

test("invalid calendar timezone fails closed before all-day interpretation", () => {
  assert.throws(() => normalizeGoogleCalendarOccurrence({
    id: "event-invalid-tz",
    start: { date: "2026-09-04" },
    end: { date: "2026-09-05" },
  }, { calendarId: "calendar-1", calendarTimeZone: "Mars/Olympus" }), (error) => {
    assert.equal(error.code, "invalid_calendar_timezone");
    return true;
  });
});

test("recurring occurrence identity uses original start and remains stable if actual start is moved", () => {
  const base = {
    id: "instance-1",
    recurringEventId: "series-1",
    status: "confirmed",
    originalStartTime: { dateTime: "2026-09-07T09:00:00+03:00" },
    start: { dateTime: "2026-09-07T10:00:00+03:00" },
    end: { dateTime: "2026-09-07T11:00:00+03:00" },
  };
  const movedAgain = {
    ...base,
    start: { dateTime: "2026-09-07T10:30:00+03:00" },
    end: { dateTime: "2026-09-07T11:30:00+03:00" },
  };

  const first = normalizeGoogleCalendarOccurrence(base, { calendarId: "calendar-1" });
  const second = normalizeGoogleCalendarOccurrence(movedAgain, { calendarId: "calendar-1" });

  assert.equal(first.providerKey, second.providerKey);
  assert.equal(first.originalStartDateTime, "2026-09-07T09:00:00+03:00");
  assert.notEqual(first.startsUnix, second.startsUnix);
});

test("timed calendar facts without an explicit offset fail closed", () => {
  assert.throws(() => normalizeGoogleCalendarOccurrence({
    id: "event-3",
    start: { dateTime: "2026-09-04T10:00:00", timeZone: "Europe/Vilnius" },
    end: { dateTime: "2026-09-04T11:00:00", timeZone: "Europe/Vilnius" },
  }, { calendarId: "calendar-1" }), (error) => {
    assert.equal(error instanceof CalendarOccurrenceError, true);
    assert.equal(error.code, "calendar_datetime_missing_offset");
    return true;
  });
});

test("cancelled, transparent and self-declined occurrences never block time", () => {
  const cancelled = normalizeGoogleCalendarOccurrence({
    id: "cancelled",
    status: "cancelled",
    start: { dateTime: "2026-09-04T10:00:00+03:00" },
    end: { dateTime: "2026-09-04T11:00:00+03:00" },
  }, { calendarId: "calendar-1" });
  const transparent = normalizeGoogleCalendarOccurrence({
    id: "transparent",
    status: "confirmed",
    transparency: "transparent",
    start: { dateTime: "2026-09-04T10:00:00+03:00" },
    end: { dateTime: "2026-09-04T11:00:00+03:00" },
  }, { calendarId: "calendar-1" });
  const declined = normalizeGoogleCalendarOccurrence({
    id: "declined",
    status: "confirmed",
    start: { dateTime: "2026-09-04T10:00:00+03:00" },
    end: { dateTime: "2026-09-04T11:00:00+03:00" },
    attendees: [{ self: true, responseStatus: "declined", email: "private@example.com" }],
  }, { calendarId: "calendar-1" });

  assert.equal(calendarOccurrenceTiming(cancelled, nowUnix), "cancelled");
  assert.equal(isBlockingCalendarOccurrence(cancelled), false);
  assert.equal(isBlockingCalendarOccurrence(transparent), false);
  assert.equal(isBlockingCalendarOccurrence(declined), false);
  assert.equal(Object.hasOwn(declined, "attendees"), false);
});

test("timing distinguishes ended, ongoing, starts-within-24h and upcoming", () => {
  assert.equal(calendarOccurrenceTiming({ status: "confirmed", allDay: false, startsUnix: nowUnix - 100, endsUnix: nowUnix - 1 }, nowUnix), "ended");
  assert.equal(calendarOccurrenceTiming({ status: "confirmed", allDay: false, startsUnix: nowUnix - 100, endsUnix: nowUnix + 100 }, nowUnix), "ongoing");
  assert.equal(calendarOccurrenceTiming({ status: "confirmed", allDay: false, startsUnix: nowUnix + 100, endsUnix: nowUnix + 200 }, nowUnix), "starts_within_24h");
  assert.equal(calendarOccurrenceTiming({ status: "confirmed", allDay: false, startsUnix: nowUnix + 90_000, endsUnix: nowUnix + 91_000 }, nowUnix), "upcoming");
});
