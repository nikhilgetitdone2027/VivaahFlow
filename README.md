# VivaahFlow — Wedding Seating & Operations Platform

VivaahFlow (the application UI currently brands itself as **Shaadi Seating**) is a wedding guest-management and seating-operations platform. It helps an organizer maintain a guest roster, model family and interpersonal relationships, define mandatory seating constraints and weighted preferences, generate and validate a seating plan, make controlled manual edits, preview last-minute changes, preserve plan versions, and share private guest seat lookups.

The repository implements a full-stack TypeScript application using React, Vite, Node.js and SQLite. Its seating engine is a deterministic, bounded heuristic optimizer with an independent validator; it is **not** a machine-learning model and does **not** guarantee a globally optimal solution.

> **Project status:** The application is deployed on AWS Lightsail in the Mumbai region and is publicly accessible at [https://shaadindecember.duckdns.org](https://shaadindecember.duckdns.org). The deployment details below are based on the deployment configuration supplied for this project. The repository's historical test report separately records local build, automated-test and 400-guest solver verification; those results should not be confused with an independent production security or load assessment.

---

## Contents

- [What the application does](#what-the-application-does)
- [Feature walkthrough](#feature-walkthrough)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [How seating optimization works](#how-seating-optimization-works)
- [Data model](#data-model)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Development workflow](#development-workflow)
- [Tests and verification](#tests-and-verification)
- [HTTP API overview](#http-api-overview)
- [Guest lookup and privacy](#guest-lookup-and-privacy)
- [Live deployment](#live-deployment)
- [Deployment architecture](#deployment-architecture)
- [Deployment operations](#deployment-operations)
- [Known limitations](#known-limitations)
- [Repository structure](#repository-structure)
- [Documentation](#documentation)

## What the application does

Wedding seating is a constraint-heavy planning problem. The organizer must account for RSVP status, table capacity, accessibility, family groups, interpersonal relationships, guest preferences and changes that can happen close to the event. VivaahFlow brings those records and workflows into one local-first application.

The supplied synthetic dataset represents one wedding with:

| Item | Sample data |
|---|---:|
| Guests | 400 |
| Tables | 40 |
| Capacity per table | 10 |
| Total table capacity | 400 |
| Confirmed guests in the default sample | 392 |
| Pending guests | 5 |
| Declined guests | 3 |

Pending RSVPs are excluded by the sample wedding's default policy. The organizer can enable them. The solver's regression test also exercises all 400 guests as eligible.

## Feature walkthrough

### 1. Organizer dashboard

The Overview / Command center summarizes the wedding, guest RSVP counts, available tables and capacity, assigned guests, active constraints and seating readiness. Wedding name, date and pending-RSVP policy can be edited.

### 2. Guest management

- Create and update guests.
- Track confirmed, pending and declined RSVPs.
- Categorize guests as Adult, Child, Elderly or VIP.
- Store group membership, contact details, dietary preferences and accessibility requirements.
- Archive guests rather than deleting their identity from the model.
- Search and filter the roster.
- Import guests from CSV with row-level validation; an invalid import is rejected rather than partially committed.
- Generate an individual private lookup link/code for a guest.

### 3. Families and groups

Organize guests into Family, Friends, Work or Other groups. Group membership contributes to a soft family-proximity score; it does not automatically force every group member to sit at one table. A mandatory together rule can be added when that is required.

### 4. Relationships

Record links between guests, including relationship type, direction, weight and an organizer-only private note. Supported relationship labels include parent/child, spouse/partner, sibling, grandparent/grandchild, cousin, aunt/uncle/niece/nephew, friend, affinity, conflict/avoid and custom.

Relationship records inform the preference score. A relationship record by itself is not a hard seating restriction. Use an active hard rule when a separation or together requirement must never be violated.

### 5. Seating constraints

Rules can be active or inactive, hard or soft, and carry a weight and explanation. The supported rule types are:

| Rule | Meaning | Hard / soft behavior |
|---|---|---|
| `together` | Keep the selected guests at one table | Hard or soft |
| `apart` | Keep selected guests at different tables | Hard or soft |
| `zone` | Place selected guests in a named venue zone | Hard or soft |
| `table` | Place selected guests at a specific table | Hard or soft |
| `near` | Prefer nearby tables | Soft only |
| `avoidZone` | Avoid a named venue zone | Hard or soft |

A hard rule is a requirement. A soft rule contributes to the weighted score and may be traded off against other preferences. The application also checks accessibility, table availability, seat capacity and locked assignments.

### 6. Venue tables and floor plan

Create and configure tables with a name, capacity, availability, accessibility flag, zone and grid coordinates. The supported sample zones are Stage, Dining, Entrance and Garden. The venue view displays table locations and seat assignments and supports desktop and mobile layouts.

The venue map is schematic. Coordinates are used for grid-based proximity, not real-world walking-route calculation.

### 7. Seating generation and independent validation

Generate a plan from the current wedding data, active rules, accessibility needs, locks and prior assignments. The returned plan includes:

- `valid`, `partial` or `infeasible` status;
- guest-to-table-and-seat assignments;
- unassigned guest IDs;
- validation violations and warnings;
- weighted preference score items; and
- solver metadata such as seed, iteration count, runtime and algorithm label.

Only a complete valid plan can become the active plan. The server independently validates a candidate before activation; a successful HTTP response can still contain a partial or infeasible candidate that was not activated.

### 8. Manual seating editor

After a plan exists, the organizer can move a guest, swap two guests, move a group to a table, lock a guest's current seat or unlock it. Edits are checked against hard rules, capacity, accessibility and locks before being committed. Undo and redo are available for assignment edits in the seating-plan view.

Before the first active plan, the editor supports a draft assignment workflow. The draft becomes active only after all eligible guests have valid seats.

### 9. What-if and crisis desk

Preview a change against the current plan before accepting it. Supported scenarios include:

- guest cancellation or arrival;
- guest archival;
- table closure;
- adding a conflict / apart rule;
- accessibility requirement changes;
- moving a guest to another group;
- keeping a family group together;
- preferring a guest's zone;
- adding a batch of guests; and
- changing whether pending RSVPs are included.

The preview reports moved guests, table changes, distance and added/removed guests. A valid preview receives a short-lived, single-use token. The organizer must explicitly accept it. Failed or rejected previews do not replace the active plan.

### 10. Version history

Save named versions, compare two versions, and restore an earlier version as a new version. Restore revalidates the historical assignments against the current guest eligibility, rules, venue and locks; a previously valid version may no longer be valid under changed conditions.

### 11. Reports

Download organizer CSV reports for tables, families, unassigned guests, accessibility and constraints. Browser print functionality can be used to print or save the organizer/guest views as PDF; the application does not implement a dedicated server-side PDF generator.

### 12. Deterministic seating assistant

The assistant accepts a small set of documented local-language command patterns, can answer limited seating questions, and can propose a supported action for organizer confirmation. Examples include:

- `show unassigned guests`
- `generate a new plan`
- `separate Rajesh Sharma and Suresh Sharma`
- `Rajesh Sharma and Suresh Sharma should never sit together`
- `seat Rajesh Sharma and Suresh Sharma together`
- `why is Meera Sharma seated?`

The assistant is a deterministic rule-based intent interpreter. It does not call an external LLM, require an AI API key, or provide unrestricted natural-language understanding. Proposed changes use a confirmation token and the same validation/optimization path as organizer actions.

### 13. Private guest seat finder

The public `/find` page accepts a per-guest bearer lookup code and returns only that guest's name, table, seat number and simple zone directions. The token is placed in the URL fragment when sharing a link, so it is not sent in the initial HTTP request. A guest cannot search the roster by name through this endpoint.

---

## Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 18.3, TypeScript | Organizer screens, floor plan, forms and guest finder |
| Frontend tooling | Vite 8 | Development server and production asset build |
| Backend | Node.js 24+ native HTTP server | Same-origin API, static asset delivery and request handling |
| Language | TypeScript 5.8 | Shared domain types and application logic |
| Persistence | Node `node:sqlite` / SQLite | Wedding state, locks, versions and audit events |
| Optimization | Custom TypeScript heuristic solver | Constraint-aware seating generation and reseating |
| Background computation | Node worker threads | Isolate solver work from the HTTP event loop |
| Unit/integration tests | Node test runner | Domain, API, persistence and workflow tests |
| Browser tests | Playwright | End-to-end UI journeys and responsive layout checks |
| Linting | ESLint 10 + typescript-eslint | Static code quality checks |

There is no separate database server, cloud AI service, payment integration or external optimizer in the supplied implementation.

## Architecture

```mermaid
flowchart TD
    O[Organizer browser] -->|Same-origin HTTP| H[Node HTTP server]
    G[Guest browser /find] -->|Private token lookup| H
    H -->|Organizer API| S[Application service]
    H -->|Static assets| V[Built React application]
    S --> D[Domain layer]
    S --> W[Worker thread]
    W --> SOL[Seating solver]
    D --> VAL[Independent validator]
    D --> SC[Scoring and disruption]
    S --> DB[(SQLite database)]
    DB --> WS[Wedding snapshot]
    DB --> VH[Version history]
    DB --> AU[Audit events]
```

### Request lifecycle

1. The browser sends a same-origin request to the Node HTTP server.
2. The HTTP layer checks the request host/origin, content type, payload size and (when configured) organizer authentication.
3. The service loads the current wedding state and checks the submitted revision for write operations.
4. Input helpers validate types, enumerations, lengths, IDs and numeric bounds.
5. For seating generation, the service starts a worker thread and passes the model, previous assignments, locks and seed to the solver.
6. The service independently validates the result. Only a valid complete plan is eligible for activation.
7. SQLite commits the model, revision, locks, active version pointer and audit event together in a write transaction.
8. The API returns the updated state or a structured error.

### Code boundaries

- `src/domain/` contains the domain types, eligibility helper, constraint validator, solver, scoring and disruption calculations.
- `src/server/` contains HTTP handling, input validation, persistence, application use cases, CSV reports, sample data, assistant intent parsing and the worker entry point.
- `src/ui/` contains the React organizer pages, shared UI/API helpers, floor-plan rendering, workflows and styles.

## How seating optimization works

The solver is custom-built and bounded. It aims to find a valid, low-disruption seating arrangement, not prove the globally best arrangement.

At a high level:

1. **Determine eligible guests.** Exclude archived and declined guests. Include pending guests only when the wedding policy enables them.
2. **Build hard-rule components.** Collapse guests connected by active hard `together` rules into components. Build separation relationships and detect direct contradictions.
3. **Calculate candidate tables.** Account for table availability, accessibility, zone/table restrictions and locked seats.
4. **Prioritize placement.** Place locked components first, then favor components with fewer feasible choices and guests with prior assignments.
5. **Search for placements.** Run up to six deterministic order/tie-break attempts. When placement is blocked, attempt bounded relocation of up to eight unlocked components.
6. **Use a small exact fallback.** For at most 20 components, explore up to 12,000 search nodes. This is a bounded fallback, not a general proof of optimality for arbitrary input sizes.
7. **Materialize seats.** Apply locks first and retain old seat numbers where possible.
8. **Improve the candidate.** Use seeded table moves and component exchanges with simulated annealing; retain the best valid candidate found.
9. **Validate independently.** Check eligibility, missing/duplicate guests, table availability, seat range, duplicate seats, accessibility, hard rules, locks and completeness.
10. **Activate only valid output.** Partial and infeasible candidates remain proposals and do not replace the active plan.

The default seed is `42`; the solver's default improvement budget is `120` iterations. The HTTP worker has a 10-second timeout. The comparison objective prioritizes fewer changed guest seats, then grid distance, then preference score.

### Score interpretation

Soft rules contribute their configured weight in proportion to satisfaction where applicable. Family proximity can contribute up to six points based on the share of a group seated at its largest shared table. Supported positive relationship types reward a shared table; `Conflict / avoid` rewards separate tables. `near` uses Manhattan distance of at most one grid unit from the first listed guest's table.

A score is a preference measure, not a proof that a plan is optimal. Use hard constraints for non-negotiable restrictions.

## Data model

The core domain model is defined in `src/domain/types.ts`.

| Entity | Important fields |
|---|---|
| Wedding | Name, date, pending RSVP policy and sample-data flag |
| Guest | Name, private token, RSVP, category, group, contact, dietary needs, accessibility and archived status |
| Group | Name and kind: Family, Friends, Work or Other |
| Relationship | Guest endpoints, relationship type, direction, weight and organizer-only note |
| Rule | Type, hard/soft mode, affected guests, target, weight, active flag, label and source |
| Table | Name, capacity, availability, accessibility, zone and grid coordinates |
| Assignment | Guest ID, table ID and seat number |
| Plan | Status, assignments, unassigned guests, violations, warnings, score and solver metadata |
| Version | UUID, name, reason, timestamp, plan and locks |

### SQLite persistence

The application uses one SQLite database per wedding. On first startup it creates schema version 1 with three tables:

- `wedding`: singleton row containing the model JSON, revision, active locks and current version pointer;
- `history`: immutable version payloads, including plan and locks; and
- `audit`: timestamped action labels and revision/version references.

SQLite write-ahead logging (WAL) and a busy timeout are enabled. A write transaction checks the expected revision and commits the model, locks, active version and audit event atomically. This is a deliberately simple single-instance storage model, not a multi-tenant or multi-writer architecture.

## Getting started

### Prerequisites

- Node.js **24 or newer** (the project declares `engines.node >=24.0.0`).
- npm compatible with the installed Node.js release.
- Git, if cloning the repository.
- For browser end-to-end tests: Microsoft Edge installed and available to Playwright as `msedge`.

Node 24 is required by the project configuration and its native TypeScript / SQLite runtime assumptions. Do not rely on an older Node release for the documented commands.

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd VivaahFlow-main
```

### 2. Install dependencies

```bash
npm ci
```

`npm ci` installs the exact dependency tree recorded in `package-lock.json`. Initial installation requires access to the npm registry unless the dependencies are already available in the local npm cache.

### 3. Build the frontend

```bash
npm run build
```

The production frontend is written to `dist/`. The Node server serves these assets from the same origin as the API.

### 4. Start the application

```bash
npm start
```

By default the server listens on `http://127.0.0.1:4173` and initializes the SQLite database at `data/shaadi.sqlite` with synthetic sample data.

Open:

- Organizer workspace: <http://127.0.0.1:4173/>
- Guest finder: <http://127.0.0.1:4173/find>
- Health endpoint: <http://127.0.0.1:4173/api/health>

The default local loopback mode does not require organizer credentials. Do not expose this unauthenticated local configuration to a public network.

### 5. Stop the server

Press `Ctrl+C` in the terminal running `npm start`. The server handles `SIGINT` and `SIGTERM` and closes the HTTP server and SQLite store.

## Configuration

The server reads configuration from process environment variables. The project does not include a dotenv loader, so set these variables in the shell or service manager before starting Node.

| Variable | Default | Purpose |
|---|---|---|
| `HOST` | `127.0.0.1` | Interface on which Node listens. Keep loopback for local unauthenticated use. |
| `PORT` | `4173` | HTTP listening port. |
| `DB_PATH` | `data/shaadi.sqlite` | SQLite database path. |
| `SEED_DEMO` | `true` | Seed synthetic wedding data when a database is first created. Set to `false` for an empty new database. |
| `ORGANIZER_USERNAME` | `organizer` | Username used with hosted HTTP Basic authentication. |
| `ORGANIZER_PASSWORD` | unset | Shared organizer password. Required for public-origin configuration; minimum 16 characters. |
| `PUBLIC_ORIGIN` | unset | Exact public HTTPS origin, for example `https://wedding.example.com`; required when binding beyond loopback. |

### Start with an empty wedding

Use a new database path and disable seeding on its first initialization.

**macOS / Linux**

```bash
DB_PATH=data/live-wedding.sqlite SEED_DEMO=false npm start
```

**PowerShell**

```powershell
$env:DB_PATH = "data/live-wedding.sqlite"
$env:SEED_DEMO = "false"
npm start
```

The seed flag only affects database initialization. Changing `SEED_DEMO` does not erase or reseed an existing database. Use a new database file when you need a clean wedding. Protect and back up the database because it contains guest details and private lookup tokens.

### Hosted configuration requirements

A non-loopback `HOST` is rejected unless `PUBLIC_ORIGIN` is configured. Public-origin mode also requires an exact HTTPS origin and an organizer password of at least 16 characters. The application expects TLS to terminate at a trusted reverse proxy in front of Node. Keep the Node port private; expose HTTPS through the proxy only.

Example environment configuration (use your own values; do not commit credentials):

```bash
HOST=127.0.0.1 \
PORT=4173 \
DB_PATH=/var/lib/vivaahflow/wedding.sqlite \
SEED_DEMO=false \
ORGANIZER_USERNAME=organizer \
ORGANIZER_PASSWORD='replace-with-a-long-random-secret' \
PUBLIC_ORIGIN='https://wedding.example.com' \
npm start
```

The reverse proxy must preserve the public `Host` and correctly forward the client address for lookup throttling. Configure HTTPS, firewall rules, backups, log retention, disk monitoring and credential handling before using real guest data. Review `DEPLOYMENT.md` and its cost checklist before creating cloud resources.

## Development workflow

The Vite development server proxies `/api` to `http://127.0.0.1:4173` (the Node backend). Run the backend and frontend in separate terminals:

**Terminal 1 — backend**

```bash
npm start
```

**Terminal 2 — Vite frontend**

```bash
npm run dev
```

Open the local URL printed by Vite. The proxy target is fixed in `vite.config.ts`; if you change the backend port, update the Vite proxy configuration as well.

## Tests and verification

Run the project checks from the repository root:

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

| Command | Purpose |
|---|---|
| `npm test` | Node unit and integration tests for solver, validator, persistence, HTTP behavior, revisions, privacy and workflows |
| `npm run lint` | ESLint checks |
| `npm run typecheck` | TypeScript compiler checks |
| `npm run build` | Production Vite build |
| `npm run test:e2e` | Playwright browser journeys and responsive checks |

The Playwright configuration uses the installed Microsoft Edge channel (`msedge`), one worker and a local test server. Its default port is `4187`; set `SHAADI_TEST_PORT` if that port is occupied. The browser suite uses isolated in-memory application storage. Build the frontend before running the browser suite.

### Verification evidence supplied with this repository

`FINAL_TEST_REPORT.md` records a local assessment dated 12 December 2026 using Node `v24.21.0` and npm `11.19.0`. It reports successful dependency installation, lint, type-check, production build, unit/integration tests, browser tests, API smoke assertions and solver performance probes. It records a valid 400-guest / 40-table result accepted by the independent validator. These are historical results from the report; they are not a claim that this README author reran the suite in every environment.

The report and progress tracker differ in the reported number of end-to-end tests (the final report says three, while the progress tracker says two). The source archive also contains the OpenAPI JSON specification but does not contain the `postman/collections/Local Smoke` collection referenced by some documentation. Treat that collection command as unavailable unless the collection is added to the repository.

## HTTP API overview

All organizer endpoints are served from the same origin as the frontend. Successful JSON responses use a `data` property; errors use an `error` object with a message and optional details.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Readiness check |
| `GET` | `/api/state` | Wedding model, active plan, locks and version summaries |
| `PUT` | `/api/wedding` | Update wedding details and pending-RSVP policy |
| `POST` | `/api/records/:kind` | Create guest, group, relationship, rule or table |
| `PUT` | `/api/records/:kind/:id` | Update a record |
| `DELETE` | `/api/records/:kind/:id` | Archive a guest, mark a table unavailable or remove another record |
| `POST` | `/api/import` | Import guests from CSV |
| `GET` | `/api/graph/:id` | Read a guest's relationship links |
| `POST` | `/api/generate` | Generate and activate a valid seating plan |
| `POST` | `/api/validate` | Independently validate assignments |
| `POST` | `/api/manual` | Move, swap, group, lock or unlock assignments |
| `POST` | `/api/simulate` | Preview a what-if scenario |
| `POST` | `/api/accept` | Accept a valid preview using its token |
| `GET` | `/api/explain/:id` | Explain a guest's current placement |
| `POST` | `/api/lookup` | Public private-code guest lookup |
| `GET` | `/api/report/:kind` | Download an organizer CSV report |
| `POST` | `/api/version` | Save a named copy of the active version |
| `POST` | `/api/restore` | Restore a version as a new validated version |
| `GET` | `/api/compare/:before/:after` | Compare guest movements between versions |
| `POST` | `/api/assistant` | Interpret a supported local assistant command |
| `POST` | `/api/confirm` | Confirm an assistant proposal using its token |

Organizer write requests include the current integer `revision`. A stale revision is rejected with `409 Conflict`; refresh state before retrying. Preview acceptance and assistant confirmation use single-use tokens tied to the revision. See [`docs/API_SPECIFICATION.md`](docs/API_SPECIFICATION.md) for request fields and the complete local API contract, and [`postman/specs/shaadi.openapi.json`](postman/specs/shaadi.openapi.json) for the OpenAPI specification.

## Guest lookup and privacy

- Lookup codes are random per-guest bearer tokens. Anyone who obtains a code can retrieve that guest's current seat; distribute links individually.
- The public lookup response is intentionally limited to guest name, table, seat and directions.
- The lookup endpoint is rate-limited in memory. It is not a substitute for a production-grade edge rate limiter.
- Organizer records, relationships and private notes should not be exposed through public routes.
- The hosted organizer configuration uses one shared HTTP Basic credential. It does not provide separate organizer accounts, role-based access, account recovery or per-user audit identity.
- Scenario and assistant proposal tokens are held in memory, expire after ten minutes, and are lost on process restart. They are not part of the SQLite backup.
- SQLite files and backups contain personal wedding information and lookup tokens. Restrict filesystem access and retention; never commit them to source control.

## Live deployment

> **Deployment status:** Deployed on AWS Lightsail

| Property | Deployed configuration |
|---|---|
| Application | Shaadi Seating Solver |
| Hosting | Amazon Web Services (AWS) Lightsail |
| Region | Mumbai (`ap-south-1`) |
| Instance name | `shaadiseatng` |
| Operating system | Ubuntu Linux |
| Instance resources | 2 vCPU, 1 GB RAM, 40 GB SSD |
| Public IPv4 | `13.234.78.66` |
| Public domain | [shaadindecember.duckdns.org](https://shaadindecember.duckdns.org) |
| Application URL | [https://shaadindecember.duckdns.org](https://shaadindecember.duckdns.org) |
| Node.js runtime | Node.js 24 |
| Application listener | `127.0.0.1:4173` |
| Reverse proxy / TLS | Caddy |
| Process manager | systemd (`shaadi.service`) |
| Database | SQLite |
| Persistent database file | `/var/lib/shaadi/shaadi.sqlite` |
| Application directory | `/opt/shaadi/app` |

The deployment uses one Lightsail instance. The React frontend and Node.js REST API are served by the same application process. Caddy accepts public web traffic and proxies it to the Node.js listener on loopback. SQLite stores application state on persistent server storage outside the application directory.

### Public links

- **Live application:** [https://shaadindecember.duckdns.org](https://shaadindecember.duckdns.org)
- **Source repository:** [github.com/mayankraj0508/shaadi_seating](https://github.com/mayankraj0508/shaadi_seating)

## Deployment architecture

```mermaid
flowchart TD
    U[Organizers and guests] -->|HTTPS| C[Caddy :443]
    U -->|HTTP redirect / ACME| C
    C -->|Reverse proxy| N[Node.js 24 app<br/>127.0.0.1:4173]
    N --> UI[React production frontend]
    N --> API[REST API]
    API --> DB[(SQLite<br/>/var/lib/shaadi/shaadi.sqlite)]
    S[systemd: shaadi.service] -. manages .-> N
    DNS[DuckDNS domain] -->|DNS resolves to public IP| C
    L[AWS Lightsail Ubuntu<br/>ap-south-1] --- C
    L --- N
    L --- DB
```

### Infrastructure components

| Component | Responsibility |
|---|---|
| AWS Lightsail | Virtual server hosting the application |
| Ubuntu | Server operating system |
| Node.js 24 | Runtime for the application server |
| npm | Dependency installation and project scripts |
| Caddy | Public reverse proxy and automatic HTTPS |
| systemd | Starts, stops, restarts and supervises the Node process |
| SQLite | Persistent wedding and seating data |
| DuckDNS | Public hostname and DNS |
| React + Vite build | Organizer UI and guest finder served by Node |

### Server paths

```text
/opt/shaadi/app
    Application source and production build

/var/lib/shaadi/shaadi.sqlite
    Persistent SQLite database
```

Keeping the database outside the application release directory allows application files to be updated without placing the database inside the code checkout. It does not replace a separate backup and restore process.

## Deployment operations

The following commands are intended to be run on the Lightsail Ubuntu instance.

### Application setup and build

```bash
cd /opt/shaadi/app
npm ci
npm run build
```

The production application is started by systemd. `npm start` is the package start command and listens on `127.0.0.1:4173` when the deployment environment is configured as shown below. For routine operation, use the systemd service rather than starting a second copy manually.

### Runtime environment

The deployment's recorded non-secret settings are:

```bash
HOST=127.0.0.1
PORT=4173
PUBLIC_ORIGIN=https://shaadindecember.duckdns.org
DB_PATH=/var/lib/shaadi/shaadi.sqlite
SEED_DEMO=true
```

Organizer authentication is configured separately through `ORGANIZER_USERNAME` and `ORGANIZER_PASSWORD`. The real password must remain on the server and must never be committed to GitHub or copied into this README. Protect the service environment file with restrictive filesystem permissions.

| Variable | Deployment purpose |
|---|---|
| `HOST` | Bind Node to loopback (`127.0.0.1`) |
| `PORT` | Internal application port (`4173`) |
| `PUBLIC_ORIGIN` | Public HTTPS origin used by hosted request validation |
| `ORGANIZER_USERNAME` | Shared organizer Basic Auth username |
| `ORGANIZER_PASSWORD` | Shared organizer Basic Auth password |
| `DB_PATH` | Persistent SQLite database path |
| `SEED_DEMO` | Controls demo-data initialization for a newly created database |

`SEED_DEMO=true` is the recorded deployment setting. The seed setting affects initialization of a new database; it should not be treated as a command to reset an existing database.

### Caddy configuration

The recorded Caddy site configuration is:

```caddyfile
shaadindecember.duckdns.org {
    reverse_proxy 127.0.0.1:4173
}
```

Caddy handles public HTTP/HTTPS requests and forwards application traffic to the Node process. The application listener remains bound to loopback rather than being directly exposed as a public service.

### systemd service management

The application is managed by `shaadi.service`.

```bash
# Inspect service state
sudo systemctl status shaadi

# Start / stop / restart
sudo systemctl start shaadi
sudo systemctl stop shaadi
sudo systemctl restart shaadi

# Start automatically after server reboot
sudo systemctl enable shaadi

# Follow application logs
sudo journalctl -u shaadi -f

# Inspect recent logs
sudo journalctl -u shaadi -n 100 --no-pager
```

### Caddy maintenance

```bash
# Check Caddy service
sudo systemctl status caddy

# Validate Caddy configuration
sudo caddy validate --config /etc/caddy/Caddyfile

# Reload Caddy after a configuration change
sudo systemctl reload caddy
```

### Health checks

The application exposes `GET /api/health`.

```bash
# Check Node locally from the Lightsail instance
curl http://127.0.0.1:4173/api/health

# Check through the public HTTPS domain
curl https://shaadindecember.duckdns.org/api/health

# Check whether systemd considers the app active
sudo systemctl is-active shaadi

# Confirm the app listener is local
sudo ss -lntp | grep 4173
```

Expected health response:

```json
{
  "data": {
    "status": "ok"
  }
}
```

### Network access

| Port | Protocol | Intended use |
|---|---|---|
| 22 | TCP | SSH administration |
| 80 | TCP | HTTP and certificate-validation traffic |
| 443 | TCP | Public HTTPS |
| 4173 | TCP | Internal Node application listener; keep private |

Do not add port `4173` to the public Lightsail firewall. Caddy should be the public entry point for web traffic; Node is configured to listen on `127.0.0.1`.

### Safe update and maintenance checklist

Before replacing application code:

1. Back up `/var/lib/shaadi/shaadi.sqlite` and verify that the backup file is readable.
2. Keep the current working application release available for rollback.
3. Update the code in `/opt/shaadi/app`.
4. Run `npm ci` and `npm run build` from the application directory.
5. Restart the service with `sudo systemctl restart shaadi`.
6. Check `sudo systemctl status shaadi` and review recent journal logs.
7. Test both the local health endpoint and the public HTTPS health endpoint.
8. Confirm organizer login, the main seating workflow and guest lookup after the update.

A simple database backup command is:

```bash
sudo install -d -m 700 /var/backups/shaadi
sudo cp /var/lib/shaadi/shaadi.sqlite \
  "/var/backups/shaadi/shaadi-$(date +%F-%H%M%S).sqlite"
```

For a live database, use an SQLite-consistent backup procedure (for example, SQLite's backup API or `.backup` command) rather than assuming a raw file copy is safe under every write condition. Store backups with restricted permissions and keep copies off the instance.

## Deployment scope and operational caveats

This is a single-instance demonstration deployment, not a highly available or horizontally scalable architecture. The Lightsail instance is the compute host; SQLite is local persistent storage; there is no separate database server, load balancer or multi-instance cluster.

The deployment configuration documents HTTPS termination at Caddy, systemd process supervision and a private loopback Node listener. It does not by itself establish a formal security audit, disaster-recovery guarantee, continuous availability, external backup retention, or production load capacity. The historical `FINAL_TEST_REPORT.md` documents local project verification; it is not a cloud penetration test or a production load test.


## Known limitations

- **Single wedding / single instance:** one SQLite database represents one wedding; the design is not multi-tenant or multi-instance.
- **Bounded heuristic optimizer:** it may return partial/infeasible results or time out on difficult large constraint sets; it does not guarantee global optimality.
- **Shared hosted organizer credential:** no individual accounts, roles, recovery flow or per-user identity.
- **Bearer guest links:** possession of a guest token grants access to that guest's current seat.
- **In-memory proposals:** what-if and assistant tokens expire after ten minutes and do not survive a process restart.
- **Limited assistant language:** deterministic command patterns, not general-purpose conversational AI.
- **Schematic venue:** Manhattan distance over grid coordinates is a planning heuristic, not a physical route or accessibility audit.
- **Manual editing behavior:** undo/redo covers assignment edits in the active seating-plan view; restore and undo are checked against current constraints.
- **PDF output:** reports are CSV; PDF output relies on browser print/save-to-PDF.
- **Single-instance hosting:** the current Lightsail deployment has one application instance and one local SQLite database; it is not a multi-instance or high-availability design.

## Repository structure

```text
VivaahFlow-main/
├── README.md
├── package.json
├── package-lock.json
├── index.html
├── vite.config.ts
├── playwright.config.ts
├── eslint.config.js
├── tsconfig.json
├── DEPLOYMENT.md
├── FINAL_TEST_REPORT.md
├── PROJECT_PROGRESS.md
├── docs/
│   ├── API_SPECIFICATION.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── DECISIONS.md
│   ├── DEMO_SCRIPT.md
│   ├── KNOWN_LIMITATIONS.md
│   ├── SOLVER_SPEC.md
│   ├── TESTING_STRATEGY.md
│   └── stack.md
├── postman/
│   └── specs/
│       └── shaadi.openapi.json
├── src/
│   ├── domain/
│   │   ├── scoring.ts
│   │   ├── solver.test.ts
│   │   ├── solver.ts
│   │   ├── types.ts
│   │   └── validator.ts
│   ├── server/
│   │   ├── assistant.ts
│   │   ├── foundation.test.ts
│   │   ├── http.ts
│   │   ├── index.ts
│   │   ├── input.ts
│   │   ├── integration.test.ts
│   │   ├── planning.ts
│   │   ├── reports.ts
│   │   ├── seed.ts
│   │   ├── service.ts
│   │   ├── solver-worker.ts
│   │   └── store.ts
│   └── ui/
│       ├── floor.tsx
│       ├── main.tsx
│       ├── records.tsx
│       ├── shared.tsx
│       ├── styles.css
│       └── workflows.tsx
└── tests/
    ├── journey.spec.ts
    └── start-local.ts
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [Solver specification](docs/SOLVER_SPEC.md)
- [API specification](docs/API_SPECIFICATION.md)
- [Testing strategy](docs/TESTING_STRATEGY.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Architecture decisions](docs/DECISIONS.md)
- [Demo script](docs/DEMO_SCRIPT.md)
- [Deployment runbook](DEPLOYMENT.md)
- [Project progress and verification record](PROJECT_PROGRESS.md)
- [Final local test report](FINAL_TEST_REPORT.md)

---

**Note:** The package is currently marked `private: true` in `package.json`. The source is suitable for repository-based development and demonstration; publishing it as an npm package is not configured.
