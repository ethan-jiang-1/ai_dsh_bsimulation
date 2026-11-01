# Feedback (append-only)

One row per human or system feedback item. The raw execution trace stays in the
DSH session log; this file is the curated product feedback ledger. `route` is
`polish`, `rerun`, `new_run`, `new_project`, or `human_decision`.

| timestamp | phase | source | session_id | feedback | disposition | route | evidence |
|---|---|---|---|---|---|---|---|
