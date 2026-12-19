# Architecture

React renders the organizer at `/` and the guest finder at `/find`. The built bundle and API use the same HTTP origin. The finder calls only the token lookup endpoint. Organizer endpoints and reports use demo access on loopback by default. A hosted configuration requires an HTTPS public origin, a strong organizer password, and TLS termination ahead of Node.

Node HTTP validates origin, content type, request size and payloads. The service applies record changes, generates solver requests, guards revisions and independently validates plans before transaction commit. A worker thread performs bounded solver work so reads remain responsive.

SQLite stores the wedding state and immutable versions. A write transaction links the active version, locks, model revision and audit record together. SQLite WAL is enabled. Scenario and assistant confirmation tokens expire after ten minutes, are bound to a revision, and are held in memory until used.

`src/domain/` contains the pure data types, validator, optimization and scoring. `src/server/` owns persistence, HTTP and use cases. `src/ui/` owns interactive views and calls the API via a common client.
