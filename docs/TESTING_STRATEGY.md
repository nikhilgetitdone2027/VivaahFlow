# Testing strategy

| Command | Coverage |
|---|---|
| `npm test` | Hard constraints, duplicate/malformed assignments, RSVP eligibility, 400-guest scale and deterministic replay, accessibility and locks, cancellation/arrival, feasible and infeasible closures, proof vs partial results, persistence, revisions, CRUD and CSV error handling, manual draft safety, versions, privacy and assistant confirmation. |
| `npm run test:e2e` | Edge desktop organizer journey, valid swap and undo, blocked edit, crisis acceptance, compare, report download, assistant confirmation, private finder and print privacy. Mobile navigation, layout and lookup error feedback have a separate check. |
| `npm run lint`, `npm run typecheck`, `npm run build` | Formatting-independent lint rules, TypeScript checking and production asset generation. |
| `postman collection run "postman/collections/Local Smoke" --no-report-events` | Five assertions against a fresh synthetic Node instance. The suite activates a new plan. Use a test database. |

The browser suite starts the real built application and uses isolated memory storage. Run its production asset build first. HTTP integration coverage reopens a file-backed database and checks persistence and authentication. The scale test explicitly confirms all 400 sample guests and measures solver wall time while preserving the recorded seed. See [the progress tracker](../PROJECT_PROGRESS.md) for actual results.
