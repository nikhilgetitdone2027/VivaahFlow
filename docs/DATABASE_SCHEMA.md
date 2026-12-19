# SQLite schema

Node creates schema version 1 on first startup using `PRAGMA user_version`. Use one database per wedding. Tables are deliberately few for atomic updates and simple portability.

| Table | Columns and meaning |
|---|---|
| wedding | Singleton id, optimistic revision, JSON model, JSON active locks, active version UUID or null |
| history | Insertion sequence, unique version UUID, JSON version containing name, reason, timestamp, plan, assignments, score and locks |
| audit | Insertion sequence, timestamp, action label and JSON revision/version reference |

The wedding model embeds guests (including private lookup token), groups, relationships, tables and constraints. Guest, group and table references are validated at the service boundary and hard constraints are rechecked before active plan writes. Organizer actions and accepted scenarios leave audit events. Preview and proposal data lives in memory and is never included in backups.

Back up SQLite with its online backup support or stop the service cleanly and copy the database together with any remaining sidecar files. Treat every backup as private wedding data.
