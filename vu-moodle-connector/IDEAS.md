# Jarvis 1.0 — development ideas

## Moodle change detector

- **Load it removes:** repeatedly opening every course to find out whether a teacher added or changed anything.
- **Data needed:** only read-only Moodle object IDs, modification timestamps, deadlines, and content hashes; no passwords or raw token in saved state.
- **Safe automation:** compare the latest read-only snapshot with the previous local snapshot and report only new, changed, or removed items, with links back to Moodle. Never submit, acknowledge, or edit anything.
- **Minimum prototype:** a small versioned JSON state file plus one `vu_moodle_changes_since_last_check` tool covering assignments and calendar events; update the snapshot only after a successful complete read, and clearly mark partial-source failures.

## Resit capacity guard

- **Load it removes:** deciding every day whether ordinary second-year coursework can wait or whether ATDS/ISDB resit preparation is falling behind before the 11 and 15 September exams.
- **Data needed:** the two confirmed exam dates, the user's chosen daily study capacity, self-reported weak topics, and read-only Moodle deadlines; it must not infer study completion from merely opening a resource.
- **Safe automation:** calculate protected resit blocks and flag deadline collisions in the daily brief, while leaving all calendar edits and completion decisions to the user.
- **Minimum prototype:** a local JSON file with fixed exam dates and target hours plus a pure planner that annotates `vu_moodle_study_brief` with `protected_resit_minutes` and a short explanation when Moodle load competes with the remaining preparation budget.

## Language lesson inbox

- **Load it removes:** trying to remember what happened in the unusual German B-level class and the new Norwegian class, then reconstructing vocabulary and questions immediately before the next lesson.
- **Data needed:** a short user-written or dictated post-class note, the next class time from the calendar, and read-only Moodle links or files when the teacher actually publishes them; no assumed access to classroom speech or private teacher messages.
- **Safe automation:** turn the note into a structured lesson record, extract candidate vocabulary, preserve unresolved questions, and prepare a ten-minute review; never send anything to a teacher or add vocabulary to an external service without approval.
- **Minimum prototype:** one local Markdown record per lesson plus a pure formatter that outputs `new_words`, `unclear_points`, `homework`, and `next_class_warmup` for the daily brief.

## Calorie-gap fallback

- **Load it removes:** deciding late in the evening how to recover a low-calorie university day without blowing the €20–30 weekly food budget or creating a pile of dishes.
- **Data needed:** a manually maintained list of foods currently at home, approximate portions eaten that day, the weekly weight trend, and a small validated table of inexpensive foods from the user's Maxima; it must not claim access to live inventory or exact store prices without a real source.
- **Safe automation:** estimate a calorie and protein range, then suggest one or two low-cleanup additions from foods already available; never order food, change supplements, or present the estimate as medical advice.
- **Minimum prototype:** a local JSON pantry list and a deterministic rule set that outputs `gap_range`, `use_at_home_first`, and one budget substitution for the evening brief.

## Payment-proof packet

- **Load it removes:** reconstructing the Legal Balance debt context, payment amount, reference details, and promised follow-up when it is time to confirm the €61.98 payment.
- **Data needed:** user-confirmed creditor and collector names, amount, deadline, bank transfer reference, and a receipt uploaded after payment; no access to bank credentials or assumption that a transfer succeeded.
- **Safe automation:** maintain a private checklist, verify that the receipt fields match the recorded case, and draft a confirmation email for approval; never initiate payment or send the message automatically.
- **Minimum prototype:** one local JSON case record plus a Markdown generator producing `payment_checklist`, `missing_evidence`, and a ready-to-review confirmation draft.

## Two-minute shutdown checkpoint

- **Load it removes:** lying awake while mentally rehearsing unfinished coursework, language-class questions, and the first task for tomorrow.
- **Data needed:** one short user-entered list of open loops, the next day's read-only calendar, and a user-chosen wake or leave-home time; it must not infer sleep quality or claim access to alarms.
- **Safe automation:** compress the list into at most three carry-overs, identify one realistic first action for the morning, and flag anything that can wait; never edit calendars, alarms, or health data automatically.
- **Minimum prototype:** a dated local JSON checkpoint plus a deterministic formatter returning `carry_over`, `morning_first_action`, and `safe_to_ignore_tonight` for the evening brief.

## Campus transition buffer

- **Load it removes:** repeatedly checking whether there is enough time to find an unfamiliar VU classroom or move between buildings before the next German, Norwegian, or programme lecture.
- **Data needed:** read-only calendar start times and locations, manually confirmed building-to-building travel estimates, and an optional user-chosen arrival buffer; it must not pretend to know a room when the source omits it.
- **Safe automation:** flag tight transitions and show a suggested leave-by time in the daily brief, while leaving navigation, calendar changes, and notifications under user control.
- **Minimum prototype:** a local JSON table of known campus transitions plus a pure function returning `location_known`, `leave_by`, and `transition_risk` for consecutive calendar events.

## No-spoiler reading re-entry card

- **Load it removes:** reopening *Dead Souls*, *Das doppelte Lottchen*, or another paused book and trying to reconstruct where the reading stopped without accidentally seeing later plot details.
- **Data needed:** book title, current page or chapter, and a few user-written notes about already-read material; no assumed access to the physical book or unread chapters.
- **Safe automation:** compress only the user's existing notes into a short recap, preserve unfamiliar names, and suggest one reflection question; never search ahead, summarize unread text, or reveal spoilers.
- **Minimum prototype:** one Markdown card per active book containing `position`, `known_people`, `open_threads`, and `next_session_prompt`, generated strictly from notes marked as already read.

## Smoke-free milestone ledger

- **Load it removes:** manually calculating how long it has been since 13 April 2026 and repeatedly wondering what the progress means after quitting nicotine.
- **Data needed:** the confirmed quit date, optional former daily spending and consumption entered by the user, and brief self-reported milestones; no access to medical records or assumption about health outcomes.
- **Safe automation:** calculate exact smoke-free days and optional money-not-spent estimates, then surface meaningful round milestones without medical promises or guilt-based messaging.
- **Minimum prototype:** a local JSON record with `quit_date`, optional `former_daily_cost`, and notes plus a pure formatter returning `days_smoke_free`, `next_milestone`, and `estimated_savings_range`.

## Retainer night close-out

- **Load it removes:** remembering at bedtime whether brushing, Tooth Mousse, and the retainer routine were actually completed instead of mentally replaying the checklist after getting into bed.
- **Data needed:** user-confirmed yes/no entries for the routine steps, optional bedtime, and only the dentist's instructions as entered by the user; no assumed access to health records or sensors.
- **Safe automation:** show a short local checklist and a neutral weekly consistency summary; never diagnose dental problems, change product use, or replace professional advice.
- **Minimum prototype:** one local JSON entry per night with `brushed`, `tooth_mousse`, and `retainer` booleans plus a formatter that returns the missing step and a seven-day completion count.

## German–Norwegian interference watchlist

- **Load it removes:** noticing too late that similar German and Norwegian words, word order, or pronunciation rules have started blending together while both university languages are active.
- **Data needed:** only mistakes the user explicitly records after each lesson, the existing language lesson notes, and the language label for each example; no assumed access to classroom audio or private messages.
- **Safe automation:** group repeated cross-language confusions and create a short contrast card before the next lesson; never record a class, contact a teacher, or claim a mistake without a user-provided example.
- **Minimum prototype:** a local JSON list of `german_form`, `norwegian_form`, `meaning`, and `user_confusion` plus a formatter that selects at most three contrast pairs for a ten-minute warm-up.

## Laptop micro-recovery selector

- **Load it removes:** deciding what to stretch during short study breaks while protecting the previously irritated elbow, occasional knee discomfort, and neck after long laptop sessions.
- **Data needed:** a user-selected session length, available break duration, and simple self-reported flags such as neck stiffness or joint pain; no sensor, MRI, or medical-record access is assumed.
- **Safe automation:** choose a gentle two-, five-, or twelve-minute mobility sequence from a user-approved library and stop on pain; never diagnose, prescribe treatment, or increase intensity automatically.
- **Minimum prototype:** a local JSON exercise library with contraindication tags plus a deterministic selector returning `duration`, `exercises`, and `stop_conditions` for the next break.
