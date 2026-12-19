# Architecture decisions

| Decision | Reason and trade-off |
|---|---|
| Node 24 and native HTTP/SQLite | Node 24.21.0 and npm 11.19.0 were available. One process covers API and persistence. Native types and explicit input validation keep HTTP handling small. SQLite allows easy startup and backup at the cost of a single-instance write model. |
| React 18.3.1, Vite 8.4.2, TypeScript 5.8.3 | React supports the full organizer workflow and small public view. Vite builds same-origin assets. Pinning versions in the lockfile makes the setup repeatable. |
| SQLite singleton with version and audit tables | Most operations act on a full wedding snapshot. A revision and transaction make edits and accepted previews atomic. The JSON model favors local simplicity over SQL querying across multiple weddings. |
| Bounded deterministic optimization plus independent validator | Component placement, ejection, a small exact-search fallback and annealing handle the demo without introducing a solver server. Large difficult instances can end in a reported partial result. |
| Guest lookup with randomized private codes | Code possession limits lookup to one guest response. Organizer-only records stay behind the organizer boundary on hosted instances. Codes travel in the fragment when sharing a link so initial HTTP requests omit them. |
| Deterministic assistant commands | Works offline with structured proposals and confirmation. Supports documented intents using the same validator and worker as the organizer. |
| Built-in test runner, ESLint, Playwright with Edge | Tests cover pure logic, live local HTTP and UI interactions using the installed browser. No cloud test services are necessary. |
