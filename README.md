# Shaadi Seating Solver

Shaadi Seating Solver is a local wedding operations app for managing guests, venue tables, seating rules and last-minute changes. The default synthetic wedding includes 400 guests and 40 ten-seat tables.

## Run locally

Install Node.js 24 LTS and npm. From this directory run:

```sh
npm ci
npm run build
npm start
```

Open [the organizer workspace](http://127.0.0.1:4173/). There are 392 confirmed guests in the sample. The demo excludes five pending and three declined guests. Use **Generate seating plan**, then open **What-if** to preview a cancellation or a new conflict. Open **Guests** and select **Guest link** on a seated guest to try the private finder. See [the demo script](docs/DEMO_SCRIPT.md).

SQLite initializes on first start and persists under `data/shaadi.sqlite`. To start an empty wedding, choose a new database path and set `SEED_DEMO=false` before first start. Keep the default loopback bind for unauthenticated local use. For live frontend development, run `npm start` in one terminal and `npm run dev` in another, then open the address printed by Vite. Installing packages requires registry access or a populated npm cache. The built application runs offline.

## Verify

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

Browser tests use installed Microsoft Edge and start an isolated local app on port 4187. Set `SHAADI_TEST_PORT` if that port is occupied. The application and browser tests do not require AWS, a hosted AI key, or a separate database process.

See [architecture](docs/ARCHITECTURE.md), [API](docs/API_SPECIFICATION.md), [database](docs/DATABASE_SCHEMA.md), [solver](docs/SOLVER_SPEC.md), [test strategy](docs/TESTING_STRATEGY.md), [limitations](docs/KNOWN_LIMITATIONS.md), [verified progress](PROJECT_PROGRESS.md) and [future deployment](DEPLOYMENT.md).
