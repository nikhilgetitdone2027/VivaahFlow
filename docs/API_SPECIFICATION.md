# Local API contract

JSON successes use `{data: ...}`. Errors use `{error: {message, details?}}` and HTTP 400 (input), 404 (missing resource), 409 (stale or invalid plan), 413 (request limit), or 500 (unexpected failure). HTML and CSV are served directly. Every organizer request is same-origin. Optional HTTP Basic credentials protect organizer routes outside the loopback demo. Public lookup returns a field allowlist and accepts a per-guest random token.

| Method and path | Request or behavior |
|---|---|
| GET /api/health | Readiness |
| GET /api/state | Wedding, guests, groups, relationships, rules, tables, current plan and versions |
| PUT /api/wedding | Wedding name, date and pending eligibility |
| POST /api/records/:kind | Create a guest, group, relationship, rule or table |
| PUT /api/records/:kind/:id | Update an existing record |
| DELETE /api/records/:kind/:id | Archive guest, close table or remove another record |
| POST /api/import | Atomic CSV guest import, with row errors on failure |
| GET /api/graph/:id | Linked people and organizer relationship metadata |
| POST /api/generate | Generate and activate only a valid result for the current revision |
| POST /api/validate | Independently check supplied or current assignments |
| POST /api/manual | Move, swap, group move, lock or unlock on current revision |
| POST /api/simulate | Preview a changed snapshot and plan |
| POST /api/accept | Accept a valid preview by token |
| GET /api/explain/:id | Current placement, hard checks and relevant scored rules |
| POST /api/lookup | Public token lookup |
| GET /api/report/:kind | Organizer CSV |
| POST /api/version | Name a copy of the active version |
| POST /api/restore | Restore a version as a new, currently valid version |
| GET /api/compare/:before/:after | Compare seat and table movements |
| POST /api/assistant | Propose a deterministic intent or return a read-only answer |
| POST /api/confirm | Confirm a proposal by token |

## Request fields

Organizer writes use the integer `revision` returned by `GET /api/state`. Fetch current state after a stale-revision error. Preview acceptance and assistant confirmation use the issued single-use `token` instead. They reject expired and stale proposals.

| Route | JSON fields |
|---|---|
| `PUT /wedding` | `revision`, `name`, `date` (YYYY-MM-DD), `includePending` (boolean) |
| `POST/PUT /records/…` | `revision`, `record` (see below) |
| `DELETE /records/…` | `revision` |
| `POST /import` | `revision`, `csv` with headers `name,rsvp,category,group,contact,dietary,accessible`; returns `{count,state}` |
| `POST /generate` | `revision`, optional unsigned 32-bit `seed`; returns `{plan,state}` |
| `POST /validate` | Optional `assignments`. Omit to verify active assignments. |
| `POST /manual` | `revision`, `action` (move/swap/group/lock/unlock). Move uses `guestId,tableId,seat`, swap uses `guestId,withGuestId`, group uses `groupId,tableId`, lock changes use `guestId`. Before the first active plan, pass a `draft` assignment array for move, swap or group. Draft mode returns `{plan,state}` and activates a plan only once every eligible guest has a valid assignment. |
| `POST /simulate` | `revision`, `type` and scenario fields. Types are cancel/archive/arrival (`guestId`), close (`tableId`), conflict (`guests`), access (`guestId,accessible`), family (`guestId,groupId`), familyTogether (`groupId`), zone (`guestId,target`), add (`names`, newline-separated), and eligibility (`includePending`). Returns `{plan,impact,label,names,token?}`. |
| `POST /accept`, `/confirm`, `/lookup` | `token`. Lookup uses the recipient’s private code instead of a proposal token. |
| `POST /version`, `/restore` | `revision` and `name` or `id`, respectively. |
| `POST /assistant` | `message` (local natural-language command). |

`record` fields for guests are name, RSVP (confirmed/pending/declined), category (Adult/Child/Elderly/VIP), accessible and optional groupId, contact and dietary. Groups take name and kind (Family/Friends/Work/Other). Relationships take from, to, type, directed, weight and an optional private note. Rules take type, mode, guests, target when applicable, weight, active and label. Tables take name, capacity, available, accessible, zone, x and y. Zone values are Stage, Dining, Entrance and Garden. An assignment has a guestId, tableId and positive integer seat.

A plan carries a valid, infeasible or partial status, assignments, unassigned guest IDs, violations, warnings, weighted score items and algorithm metadata. A successful HTTP response can contain a failed candidate. Only valid complete plans activate. Public lookup returns exactly `name`, `table`, `seat` and `directions`. The API also uses 401 for missing organizer authentication, 403 for rejected origin or host, 415 for unsupported request content type, 429 for lookup throttling, and 503 for a solver timeout or missing frontend build.

The [OpenAPI contract](../postman/specs/shaadi.openapi.json) and generated `Shaadi API` collection provide the endpoint inventory. On a fresh synthetic local instance run `postman collection run "postman/collections/Local Smoke" --no-report-events` to exercise health, the demo, plan generation, lookup and rejection of invalid seating.
