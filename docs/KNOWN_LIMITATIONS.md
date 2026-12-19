# Known limitations

- One wedding per SQLite database and one serving application instance. Organizer authentication for a hosted demo uses one shared credential, without organizer accounts, role delegation or credential recovery.
- Reseating uses bounded search. Some large, highly constrained inputs may return a partial candidate or time out. Candidate output stays outside the active plan.
- Draft seating stays in the open Seating plan view until the complete plan passes validation. Undo and redo cover the most recent assignment edit in that view. Restore and undo use the current hard rules, guest eligibility, venue, and locks.
- Venue facilities and the main aisle are schematic. Walking distance uses Manhattan distance on table coordinates. Historical comparison uses the current venue coordinates.
- The assistant understands documented local phrases and exact guest names or IDs.
- Reports export CSV. Organizer and guest PDFs use the browser Print / Save as PDF dialog.
- Lookup codes are bearer tokens. Anyone who receives a code can look up that one guest’s current assignment. Distribute links individually.
- Scenario previews and assistant proposals expire after ten minutes or a process restart. Only accepted versions persist.
- AWS deployment and Linux reverse-proxy smoke tests have not been performed.
