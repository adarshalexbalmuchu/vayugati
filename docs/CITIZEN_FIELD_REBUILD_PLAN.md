# Citizen and field screens: rebuild plan (10 Nov 2026)

Why: the loop (citizen reports, command works it, the field acts, the result is checked, the citizen sees it) is a moat, but the two screens at its ends have not been
improved since July (`CitizenView.tsx` 19 Jul, `FieldView.tsx` 22 Jul) while the command side has. The back end is deep (incidents, interventions, evidence, impact evaluation,
"action completed" kept apart from "pollution reduced" in the database); the screens do not use it well.

## What is wrong today (read from the code, 10 Nov 2026)

Citizen (`/citizen`)
- One long scroll that opens with the ward's air reading and a forecast, not with the job (reporting). Jharkhand has no readings, so there it would open empty.
- The report is free text plus an optional photo and GPS. No structured type, no pin on a map, no receipt, no reference number, no "what happens next".
- Two status systems side by side: the report's own ("Submitted, Verified, Assigned, Acted, Resolved, Rejected") and the incident card's (nine other words). A citizen can read "Acted" and "Checking" for the same report.
- Jargon and emoji as icons; no Hindi interface (the Hindi advisory exists only inside a report row); no draft kept if the connection drops.

Field (`/field`)
- One long scroll: air reading, forecast, "attribution", then a queue where **one tap moves a report from Verify to Act to Resolve with no proof**. The evidence tables exist; this screen
  does not write to them. A report can be "resolved" with nothing to show for it.
- Words only an insider understands ("gati", "local excess").
- No offline drafts, no required photo, GPS or checklist at the moment of action.

## Standards for the rebuild (the same as the platform)

1. **Plain words**, one status vocabulary, every status says what happens next. Hindi-ready: every string lives in one file.
2. **Nothing moves forward without proof.** "Work done" needs a geotagged photo, a note and a checklist; "result checked" is made by the system or command from the impact evaluation, never by the officer.
3. **Evidence is sourced.** Anything we show about a site says where it comes from (the platform's rules).
4. **Phone first**, one thumb, slow networks: drafts kept on the device, retries, clear "saved on this phone, not sent yet".
5. **Honest about limits**: no promise of a time, no claim that air improved unless the impact evaluation says so.
6. **Tested**: pure rules have unit tests; screens have a fixture page rendered by a browser script (as the map has), so a screen can be looked at without a login.

## Status (10 Nov 2026)

Phases 1 and 2 are built and tested; the rest are open. The map side and the commander and dashboard screens were left untouched (owner's instruction); the two screens are the same for Delhi and Jharkhand and adapt to whether a city has air readings (the air section is not shown where there are none).

- **Phase 1, done.** `CitizenView` is now: the big "Report a problem" action first (three steps: what, where, photo and send; a receipt with a reference number `VG-000123` and what happens next), "My reports" with ONE five-stage line per report
  (Received, Being checked, Action underway, Result being checked, Closed; or "Not taken forward" with what to do next), then "Air near you today" below, only where there is a reading. The rules are in `web/src/lib/citizenReport.ts` (every word the citizen reads is in that file, ready to translate); the parts in `web/src/components/citizen/`.
  The incident card no longer repeats its own status beside the progress line (`hideStatus`).
- **Phase 2, done.** `FieldView` is now: your work, reports to handle (priority as a word: High, Medium, Low; the kind of problem in the citizen's words), and each report offers ONE next step: **Check it** (needs a few words) or **Work done** (needs a few words and a photo). The place is recorded with the note when the phone allows. There is no one-tap Resolve: whether the air improved is checked by the command centre. (In practice the old Resolve was unreachable, since the queue reloads without "acted" reports.)
  The rules are in `web/src/lib/fieldWork.ts`; the parts in `web/src/components/field/`. The note, the photo link and the place travel in the existing `update_report_status` note, so there is no migration.
- **Tests.** `npm run test:citizen` drives a fixture page (`citizen-smoke.html`, no login, no database) at a phone width: 34 checks. 15 more unit tests for the rules.
- **Still to do from the standard:** the checklist at "Work done" and writing to `action_evidence` (today the proof is a note, a photo and the place, in the status note).
- **Left as it was for now:** `MissionsView` (evidence missions already require a checklist and geotagged proof).

## Phases (each ends with something usable)

1. **Citizen: report and follow (this pass).** A three-step report (what, where, photo and send), a receipt with a reference number and what happens next, and one five-stage tracker
   (Received, Being checked, Action underway, Result being checked, Closed) built from the report and incident statuses together. The air reading moves below the job and is hidden where there is none.
2. **Field: tasks with proof.** Task cards ranked as today but in plain words; "Start work" and "Work done" each need a photo, GPS, a note and a checklist, written to `action_evidence`; no one-tap Resolve.
3. **Evidence pack on a report.** The platform's "around this site" facts and the change since 2000 attached to the report for the commander and the officer (Jharkhand first, where the data platform lives).
4. **Hindi, then offline drafts and a retry queue.**
5. **Jharkhand version**: the same flow on the map-first city, pins on the map, no air reading.

## Out of scope for now
Changing the database (no migration in phase 1: the chosen type is written into the report text, which the classifier already reads), the Delhi commander screens, notifications.
