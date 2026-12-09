# AcadPath

A USC-themed academic pathway planner built on the existing Vinext/React, TypeScript, and Cloudflare D1 architecture. Uses text branding and a generic academic icon, without official university assets.

## Run

Requires Node.js 24 and npm. In Windows PowerShell:

```powershell
npm.cmd ci
npm.cmd run db:migrate
npm.cmd run dev
```

The dev/build commands prepare local PDF and OCR worker assets automatically. Open the server's Local URL, normally http://localhost:3000. Local development uses one development identity; new databases start without a curriculum. Production authentication remains the existing Sites/ChatGPT integration. Host behind Sites, which owns trusted identity headers and sign-in routes.

No new database migration is required for this update. Existing imported records remain compatible. Legacy records marked as sample data are hidden from the workspace; a real prospectus upload replaces them using the existing revision. The API rejects saving sample records. Test curricula and CSV/PDF fixtures live only under `tests/fixtures/` and are not public downloads. `db:migrate` applies the existing schema to a fresh local database.

For repeatable local upload testing, open **Settings → Development / Testing → Reset Academic Record**. Confirming removes only the signed-in account's saved curriculum, statuses, plan, profile, and settings, then returns to onboarding without a refresh. This control appears only in development. `DELETE /api/record` uses the existing authentication and rejects cross-origin deletion; it cannot target another account.

## Student flow

1. A new account sees only the setup invitation.
2. Choose a PDF, PNG, JPG, or JPEG prospectus. Replace/remove the file or cancel processing at any time.
3. Review real extracted rows. Correct code, name, units, prerequisites, year, and semester; add missing rows or remove unwanted ones. Source text and optional corequisites are available per row.
4. Confirm the reviewed curriculum. This persists the curriculum with setup incomplete, without assumed progress or plans.
5. Review completed, currently taking, remaining, failed, and dropped statuses, then save. Only then do the dashboard, map, planner, and simulator become available.
6. Plan semesters using real prerequisites and explicit planning assumptions. Simulations never save changes to the real record.

Replacing an existing curriculum requires confirmation and resets its statuses and plan. The selected file and extracted text stay in the browser; only the confirmed structured curriculum and filename/extraction method are saved.

## Extraction

PDF.js reads PDF text. Tesseract performs English OCR for images and scanned PDF pages. Worker code and language data are served locally from generated `public/extraction/` assets; no document is sent to an OCR service and no API key is required.

Limits: 20 MB, 20 PDF pages, 25-megapixel images, and 300 subjects. Row recognition is conservative and heuristic. Uncertain values remain blank and must be corrected. Unrecognized documents show an empty review, never substitute subjects. Complex or side-by-side tables, low-resolution scans, unusual course codes, and wrapped cells may require manual reconstruction. Password-protected PDFs require an unlocked copy.

Review is mandatory: OCR and document layout recognition are fallible. Prerequisites use all-of semantics. Planning semesters default to the prescribed semester and can be edited during review. Confirm actual sections in USC ISMIS. USC handles off-semester petitions and tutorials through its [enrollment guide](https://enrollmentguide.usc.edu.ph/enrollment-guide). The planner preserves the two-semester calendar for existing curricula and includes Summer as a third period when present in the reviewed curriculum. Selected planning terms and the personal unit cap are assumptions, not verified USC section availability or official unit limits. Year-standing requirements are stored separately from course prerequisites; unverified standing produces conditional plans, and confirmed-unmet standing blocks eligibility. No standing policy is inferred from units or prescribed year. Legacy CSV/JSON validation remains for existing tests/data compatibility but is no longer the student upload flow.

## Academic model and persistence

`lib/academic.ts` owns prerequisites, eligibility, blockers, progress, planning, graduation projections, and simulation. `lib/import.ts` validates confirmed curricula and saved records. `lib/prospectus.ts` parses source rows without UI dependencies; `lib/extract-prospectus.ts` handles browser PDF/OCR processing.

The D1 `student_records` table stores each authenticated student's validated document atomically with revision checks. Setup state is stored in the same document. No academic records are stored in browser storage. Existing records without a setup flag remain available.

Only completed subjects satisfy prerequisites today. Current subjects count toward future projections only when the student enables the pass assumption. Corequisites require completed or concurrent enrollment. Both UI and API reject conflicting new plans/settings; grade changes can retain an existing plan with visible conflicts. Invalid saved plans suppress graduation estimates.

## Verify

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
# With the local development server running:
npm.cmd run test:flow
```

Unit tests cover academic rules, parsing, incomplete extraction, file limits, setup state, and simulation isolation. HTTP tests cover confirmation, status completion, persistence, revisions, planning, validation, authentication, unauthorized and cross-origin reset rejection, idempotent deletion, and two reset/import cycles. They restore an existing record and return a fresh test database to its no-record state.

Use a separate local D1 store for verification to preserve your development record:

```powershell
npx.cmd wrangler d1 migrations apply DB --local --config wrangler.local.json --persist-to .wrangler/prospectus-verification
$env:ACADPATH_TEST_STATE='.wrangler/prospectus-verification'
npm.cmd run dev
# Run test:flow in a second terminal.
```

Clear `ACADPATH_TEST_STATE` before returning to your normal local database. The frontend was visually reviewed at desktop (1440x1000), tablet (820x1000), and mobile (390x844) sizes. Wide curriculum tables scroll within their containers; the academic timeline stacks vertically on smaller screens. Browser checks cover prerequisite tracing, subject drawers, keyboard focus, reduced motion, mobile navigation, and page overflow.

## Limitations

- No section capacity, grade thresholds, OR prerequisites, residency rules, or institutional overrides. Academic standing requires explicit verification; no USC standing formula is inferred.
- Graduation estimates use a deterministic scheduler with a 24-term horizon and assumed future passes, not guaranteed enrollment dates.
- Simulation compares one scenario at a time and cannot be applied to the real record.
- Complex prospectus layouts may need manual corrections; extraction is not official curriculum verification.
- Hosted authentication continues to require the existing Sites integration.

## Presentation: December 10, 2026

Bring an actual USC prospectus PDF (or a clear PNG/JPG), plus its printed curriculum totals and the student's own subject statuses. No demonstration curriculum is bundled in the production interface. Rehearse extraction before the presentation; review and correct all uncertain rows rather than treating extraction as official academic advice.

Demonstration sequence:

1. Sign in through the hosted Sites sign-in screen; open the clean workspace. Use a reviewed deployment; uncommitted local fixes are not live.
2. Choose **Upload Curriculum**, select the USC prospectus, and choose **Read Prospectus**.
3. Compare codes, titles, credit units, years, semesters, prerequisites, corequisites, and totals against the document. Use **Source and course details** to check offerings and evidence. Correct uncertain fields before confirming.
4. Confirm the curriculum with Summer and source standing requirements intact. Mark actual subject statuses and save to open the dashboard. Standing can remain unverified: the plan must clearly show conditional eligibility until verified. Elective completion requires a listed equivalent, an explicit credit-verification checkbox, and a source note.
5. Show completed units and eligible subjects; open a subject and trace its requirements in **Course Map**.
6. In **Semester Planner**, explain the academic year, future semester, unit cap, and current-pass assumption. Suggest or edit a plan, resolve any conflicts, then save.
7. Demonstrate **What If**; explain that simulations do not change the saved record.
8. Reload the workspace to demonstrate persistence. Confirm unsaved-change warnings by editing a field and attempting to navigate away; choose Cancel to keep the edit.

Local verification uses the commands above. The supported local sign-in URL is `http://localhost:3000/signin-with-chatgpt?return_to=/workspace`; the local identity is shared development state, not a multi-user deployment. Development labels and record-reset controls are hidden when running a production build.

Production preparation:

```powershell
npm.cmd run build
npm.cmd start
```

`start` runs the built Cloudflare Worker locally for smoke checks; it does not provide the hosted Sites authentication dispatcher. Do not expose that raw Worker as a public authenticated deployment or forge identity headers in the presentation. Production must run behind Sites, which owns sign-in/sign-out/callback routes, supplies trusted `oai-authenticated-user-id` and `oai-authenticated-user-email` headers, enforces the Site audience, and binds the real D1 database as `DB`. The zero UUID in local Wrangler configuration is a local placeholder, not a production database ID. The existing `drizzle/` migration must be applied by the hosting workflow for a fresh production database.

There is no standalone production deployment script in this repository. After review and explicit approval, publish the reviewed source and matching build using the existing Sites workflow for the project in `.openai/hosting.json`; preserve its audience and D1 binding. Build output is `dist/server/index.js`, `dist/client/`, and `dist/.openai/`. Do not run a bare `wrangler deploy` against the local placeholder configuration. No source changes, commits, pushes, or deployments are authorized by running the local checks.

The supplied BSCS 2023 PDF was checked locally with PDF.js and visually inspected: 61 subjects, 175 units, eight prescribed academic terms, six summer subjects, three structured year-standing constraints, and five elective slots with appendix options. Curriculum confirmation, progress updates, conditional summer planning, What If simulation, and API save/reload passed in an isolated local database. The test uses disposable statuses, not actual student grades, and restores the empty database afterward. No source PDF or extracted curriculum is bundled in production.

Standing verification lives in **Curriculum ? Standing and elective verification**. Unverified is distinct from confirmed-met and confirmed-unmet. Record the source of each confirmation; a personal confirmation is not an automated university decision. Conditional prerequisite chains remain labelled in the planner and estimates. Elective options retain the original slot and its units; the same equivalent cannot earn credit for multiple slots or duplicate a required subject. Unlisted substitutions are not automatically accepted.

To rerun the real-document acceptance check, use an empty isolated local database:

```powershell
$env:WRANGLER_WRITE_LOGS='false'
$env:WRANGLER_LOG_PATH='.wrangler/logs'
npx.cmd wrangler d1 migrations apply DB --local --config wrangler.local.json --persist-to .wrangler/usc-blocker-acceptance
$env:ACADPATH_TEST_STATE='.wrangler/usc-blocker-acceptance'
npm.cmd run dev
# In another terminal:
$env:ACADPATH_PROSPECTUS_PATH='C:/Users/Dhanwil/Downloads/BSCS_Prospectus_2023.pdf'
node --test tests/usc-workflow.test.ts
```

Manual browser acceptance: sign in, upload that PDF, review 61 rows/175 units and eight term totals, verify that the six Summer subjects and three standing labels are preserved, then confirm. Save truthful statuses, inspect Summer in Course Map, suggest a plan, check the conditional standing banner and personal planning assumptions, save, run a What If scenario, and reload to confirm persistence. For elective credit, choose a listed option, verify the slot credit with a note, mark the slot completed, and confirm that units increase only once. Attempt the same option in a second slot and check that saving is rejected. For standing, test unverified, confirmed-met with a note, and confirmed-unmet with a note; restore truthful values afterward. Also check Cancel on the unsaved-change prompt and mobile table/card layouts.

Release verification still requires an actual USC document upload in a browser and a two-account hosted sign-in/isolation check. Automated PDF fixtures and local HTTP tests establish regression coverage, not successful real-document or hosted authentication verification. The currently published Site does not automatically include uncommitted local edits.

Planning loads default to the imported prospectus totals for each prescribed curriculum year and term, including Summer. Suggested plans do not advance subjects ahead of their prescribed position; backlogs use available capacity subject to prerequisites and selected planning terms. When a matching prescribed term is past, retakes use its most recent preceding load of the same type. These are planning budgets, not official USC maximum enrollment limits. **Semester Planner ? Planning load** switches between prospectus loads and a personal cap. Existing saved numeric caps are preserved as personal settings. Set the academic year, first future term, and curriculum-year position to match the student's next planning period; the suggested position uses current and remaining subjects, never an inferred official standing. Graduation dates assume successful completion and fulfillment of standing requirements, with eligibility warnings shown separately.
