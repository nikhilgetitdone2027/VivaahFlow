# Shaadi Seating Solver - Complete Testing and Verification Report

Assessment date: 2026-12-12
Assessment scope: local execution only. No AWS resources, credentials, deployment, paid services, or external dependencies were used.

## A. Environment

- Node.js: `v24.21.0` (requirement: 24 or higher; satisfied)
- npm: `11.19.0`
- Operating system: Microsoft Windows 11 Home Single Language, version 10.0.26300, 64-bit
- Project root inspected: `C:\Users\Admin\Downloads\Shaadi-Seating-Solver-Handoff\shaadi-seating-solver`
- Dependency installation: PASS
- `npm ci`: succeeded in 5 seconds after the dependency changes
- Packages installed: 121
- Audited packages: 122
- Dependency conflicts: none
- Missing dependencies: none
- Security audit findings from npm: 0 vulnerabilities
- ESLint upgraded from `9.39.5` to supported compatible `10.17.0`
- Newman `6.2.3` was used for an isolated collection run, but was not retained as a project dependency because its transient install reported 19 vulnerabilities. A clean `npm ci` afterward reported 0 vulnerabilities.

## B. Test Summary

| Test Category | Status | Passed | Failed | Skipped | Remarks |
|---|---|---:|---:|---:|---|
| Dependency installation | PASS | 1 | 0 | 0 | `npm ci` succeeded; 0 vulnerabilities |
| Lint | PASS | 1 | 0 | 0 | `npm run lint` exited 0 |
| Typecheck | PASS | 1 | 0 | 0 | `npm run typecheck` exited 0 |
| Unit tests | PASS | 6 | 0 | 0 | Solver/domain tests |
| Integration tests | PASS | 3 | 0 | 0 | SQLite, HTTP, persistence, privacy, auth, and manual draft tests |
| Production build | PASS | 1 | 0 | 0 | Vite built 19 modules and produced `dist` assets |
| E2E tests | PASS | 3 | 0 | 0 | Floor-plan desktop/mobile visual checks, organizer journey, and mobile/lookup checks |
| API tests | PASS | 5 | 0 | 0 | Five-request Local Smoke collection executed through Newman; 5 assertions passed |
| Performance tests | PASS | 8 | 0 | 0 | Local solver probes; 400-guest scenario also passed in the formal test suite |

The formal `npm test` command executed 9 tests: 9 passed, 0 failed, 0 skipped, 0 cancelled. The test duration was 1162.2996 ms.

## C. Bugs and Issues

### No confirmed application bugs

No functional, data-integrity, solver, API, build, or UI bug was confirmed during this assessment.

### Resolved - Deprecated ESLint package warning

- Exact file path: `C:\Users\Admin\Downloads\Shaadi-Seating-Solver-Handoff\shaadi-seating-solver\package.json`
- Relevant dependency: `devDependencies.eslint`
- Description: the previous pinned ESLint version was no longer supported.
- Resolution: upgraded to `eslint@10.17.0`, the current supported release compatible with Node 24 and `typescript-eslint@8.75.0`.
- Verification: `npm ci`, lint, typecheck, unit/integration tests, build, and E2E all passed after the upgrade.

### Low - Newman collection format and repeatability

- Exact file path: `C:\Users\Admin\Downloads\Shaadi-Seating-Solver-Handoff\shaadi-seating-solver\postman\collections\Local Smoke`
- Relevant command: `npx newman run <converted collection>`
- Description: the existing collection is Postman YAML, while Newman consumes a standard Postman JSON collection.
- Reproduction: run Newman directly against the YAML collection folder; it cannot consume that folder format.
- Expected behavior: a repeatable collection runner should consume the checked-in collection directly.
- Actual behavior: the exact five requests and assertions were converted to a temporary Newman JSON collection and passed against a disposable database. Newman was not retained because `newman@6.2.3` introduced 19 audit findings.
- Recommended fix: add a standard Postman JSON export or a maintained conversion script if repeatable Newman runs are required.

## D. Feature Verification

| Major Feature | Classification | Evidence |
|---|---|---|
| Application launch and organizer access | Working and verified | `npm start` served health and frontend with HTTP 200; E2E organizer journey passed |
| Guest creation and management | Working and verified | E2E guest creation/search; integration CRUD/archive tests |
| Family and relationship information | Working and verified | E2E relationship graph; integration relationship creation and private note checks |
| Seating constraints | Working and verified | E2E constraint creation; solver together/apart/zone tests |
| Seating generation | Working and verified | E2E and HTTP generation; independent validator accepted results |
| Floor plan rendering | Working and verified | Desktop and 390px visual test asserted 40 table positions, readable labels, 10 visible seats, no page overflow, and captured screenshots |
| Manual seating changes | Working and verified | E2E swap, undo, redo, blocked move, and draft safety checks |
| Crisis reseating and preview | Working and verified | E2E cancellation preview/accept; integration cancellation and closure checks |
| Guest lookup | Working and verified | E2E private guest link; HTTP lookup; invalid code feedback |
| Reports | Working and verified | E2E CSV download; integration CSV privacy check |
| Data consistency after refresh/restart | Working and verified | File-backed SQLite reopen and active-version persistence checks |
| Assistant | Working and verified | E2E proposal/confirmation; integration assistant confirmation |
| Mobile navigation | Working and verified | 390 px viewport navigation and horizontal overflow check |
| Authentication and authorization | Working and verified | HTTP 401 without credentials, authenticated state read, and origin rejection |
| Malformed and invalid requests | Working and verified | HTTP validation, malformed JSON/CSV, invalid assignment, stale revision, and invalid plan checks |
| Postman Local Smoke collection | Working and verified | Exact five requests were converted to temporary Newman JSON and ran against a disposable database: 5 requests, 5 assertions, 0 failures |

Visual test artifacts:

- Desktop screenshot: `C:\Users\Admin\Downloads\Shaadi-Seating-Solver-Handoff\shaadi-seating-solver\test-results\journey-floor-plan-renders-c26d7-t-desktop-and-mobile-widths\floor-desktop.png`
- Mobile screenshot: `C:\Users\Admin\Downloads\Shaadi-Seating-Solver-Handoff\shaadi-seating-solver\test-results\journey-floor-plan-renders-c26d7-t-desktop-and-mobile-widths\floor-mobile.png`

## E. Performance Results

The solver measurements below were produced by direct local probes with the independent validator. Runtime is solver wall time returned by `solve()`, not a claim of global optimality.

| Scenario | Guests | Tables | Assigned | Unassigned | Violations | Runtime | Independent Validator |
|---|---:|---:|---:|---:|---|---:|---|
| Small | 20 | 3 | 20 | 0 | 0 | 11.5 ms | Accepted |
| Medium | 200 | 20 | 200 | 0 | 0 | 26.0 ms | Accepted |
| Large | 400 | 40 | 400 | 0 | 0 | 47.0 ms | Accepted |
| Together, separation, zone, accessibility, lock | 400 | 40 | 400 | 0 | 0 | 85.2 ms | Accepted |
| RSVP exclusion | 400 | 40 | 399 | 0 eligible | 0 | 43.7 ms | Accepted |
| Impossible packing | 2 | 1 | 0 | 2 | `no_table` | 0.0 ms | Rejected as expected |
| Crisis cancellation | 400 | 40 | 399 | 0 eligible | 0 | 53.8 ms | Accepted |

Additional formal test evidence:

- The 400-guest all-eligible test recorded solver runtime of 94.5 ms and test duration of 167.4213 ms.
- The post-change formal test run recorded a 400-guest solve runtime of 113.1 ms and total test duration of 1370.9179 ms.
- The formal test independently validated the 400 assignments and confirmed deterministic replay.
- A conflicting accessibility/lock scenario was also deliberately exercised and correctly returned `infeasible`; the valid accessibility/lock scenario above passed.
- Existing formal tests covered capacity, duplicate guests/seats, unknown IDs, inaccessible tables, locked seats, insufficient capacity, contradictory rules, cancellation, late arrival, feasible table closure, and partial/exhausted search.

The solver uses bounded heuristic search and explicitly does not guarantee global optimality. The results above demonstrate valid solutions, not optimal solutions.

## F. Security Findings

### Confirmed vulnerabilities

No confirmed vulnerability was found.

### Potential risks

- Organizer authentication is a single shared credential for a hosted configuration. There are no organizer accounts, role delegation, account recovery, or per-user audit identity.
- Guest lookup codes are bearer tokens. Anyone who receives a code can retrieve that guest's current assignment.
- Scenario and assistant proposal tokens are held in memory, expire after ten minutes, and are lost on process restart.
- The application is designed for one SQLite database and one serving instance. A hosted multi-instance deployment would require a different persistence and token architecture.
- Hosted TLS termination and reverse-proxy behavior are not verified locally.

These are documented design limitations or deployment risks, not confirmed vulnerabilities in the tested local configuration.

## G. Remaining Work

1. Add a standard Postman JSON export or conversion script if repeatable Newman runs are required.
2. If a hosted demo is intended, test HTTPS, reverse-proxy forwarding, strong organizer authentication, and process-restart behavior.
3. If a live multi-instance deployment is intended, replace single-instance SQLite and in-memory proposal tokens with a shared persistence/session design.
4. Keep the solver's bounded-search limitation visible in demo messaging; do not represent heuristic results as globally optimal.

## H. Final Verdict

1. **Is the application running successfully locally?** Yes. `npm start` served the health endpoint and frontend with HTTP 200, and the Playwright suite launched the real local application successfully.
2. **Does the production build succeed?** Yes. `npm run build` completed successfully.
3. **Are all automated tests passing?** Yes. `npm test` passed 9 tests, `npm run test:e2e` passed 3 tests, and the five-request Newman Local Smoke collection passed 5 assertions.
4. **Does the seating solver produce valid results?** Yes. Formal tests and direct probes produced valid complete plans accepted by the independent validator. This does not establish global optimality.
5. **Has the 400-guest scenario actually been tested?** Yes. The formal all-eligible 400-guest test passed, and direct 400-guest measurements were performed.
6. **Are all major user journeys verified?** Yes for the local application. Organizer, guest, constraint, generation, floor-plan visual layout, manual edit, crisis, lookup, reports, persistence, assistant, and mobile journeys were exercised.
7. **Are there any critical or high-severity issues?** No confirmed critical or high-severity issues.
8. **Is the project ready for a live hackathon demonstration?** It is ready for the documented local hackathon demo, with the caveats above. It is not ready for hosted/AWS deployment because hosted proxy and deployment behavior remain untested.
9. **What exactly must be fixed before submission?** No application code fix was identified. The only remaining tooling improvement is a standard JSON export or conversion script for repeatable Newman runs.
10. **What remains unverified?** Hosted HTTPS/reverse-proxy behavior, AWS deployment, Linux deployment behavior, direct execution of the checked-in Postman YAML collection by a Postman runner, and global solver optimality.
