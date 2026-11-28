## ADDED Requirements

### Requirement: Brief rendering normalizes gap routes, omits empty verified-crux noise, and syncs confirmed decisions

The decision brief renderer SHALL strip duplicate leading `${route_kind}:` prefixes in `gaps[].route`, omit `; no owner/no route` on empty `verified` crux items, render `decisions recorded` once under Provenance after syncing confirmed `DEC-*` ids from `decisions/DECISIONS.md`, and fail `checkBrief` when confirmed decisions are missing.

#### Scenario: Rendering gap prefixes, verified crux lines, and post-decision provenance sync

- **WHEN** `DECISION.json` contains a gap with `route_kind: 'evidence'` and `route: 'evidence:interviews'`, a `verified` crux item without `owner` or `route`, and `decisions/DECISIONS.md` records confirmed `DEC-001` and `DEC-002` beyond `provenance.decisions_recorded`
- **THEN** `bsim brief <run> --write` renders `route evidence:interviews` (not `evidence:evidence:`), omits `; no owner/no route` from the verified crux line while retaining owner/route on `not_verified` items, renders `decisions recorded` only under `### Provenance` with the synced `DEC-*` ids, and updates `brief_digest` consistently
- **AND** if `DECISIONS.md` gains another confirmed `DEC-*` row absent from `provenance.decisions_recorded`, `checkBrief` fails naming the missing decision id until `bsim brief --write` re-syncs it
