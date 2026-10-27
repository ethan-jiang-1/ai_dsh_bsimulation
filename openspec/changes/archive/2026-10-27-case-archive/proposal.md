# Proposal: 2026-10-27-case-archive

## Why

A case is deleted with `rm`. There is no soft delete, no restore, no explicit
purge confirmation, and no audit row. FAQ 26 treats deletion/retention as a
lifecycle, not a cleanup afterthought. The data card says a case is deleted by
deleting its directory; that is honest but not a product surface.

## What Changes

- `bsim archive <case> --yes` moves the case to
  `<case-root>/.archive/<basename>__<utc>/` and writes a sidecar
  `<basename>__<utc>.json` with the original basename and run id. A live
  `.bsim.lock` refuses the move. The case itself is unchanged.
- `bsim restore <archived> [--to <dir>]` moves it back to its original basename
  (or `--to`), refuses an existing target, removes the sidecar, and appends a
  `restore` check-log row.
- `bsim purge <archived> --id <run_id> --yes` removes only an archived case whose
  `state.run_id` matches, appends an audit row to
  `<case-root>/.archive/_audit.jsonl`, and never touches a DSH session log.
- `bsim list`/`index` keep ignoring dot directories, so `.archive` is not a
  case. No automatic retention/prune is added.
- 明确不做：no automatic deletion, no retention timer, no session-log delete, no
  status field for archived, and no in-place archive of a locked case.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the case lifecycle and `deployment` owns the case
  root/archive location.

### Modified Capabilities

- `run-protocol`: archive/restore/purge are explicit, reversible, auditable
  commands.
- `deployment`: the archive lives under the case root and is not a case.

## Impact

- Owner files: new `packages/bizsim-pack/src/lib/case-archive.mjs`,
  `scripts/bsim/commands/archive.mjs`, `cli.mjs`, data card, README, manual.
- Compatibility: new commands only; no existing case or state is rewritten.
  `.archive` is a dot directory, already skipped by `list`/`index`.
- Acceptance: archive requires `--yes`; `list` hides it; restore returns it;
  purge requires the archived id + `--yes` and writes audit; no session log is
  touched; `pnpm verify`/`pnpm test` green.

## Decomposition

- source_issue: `2026-10-27-case-export-and-archive`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: archive/restore/purge is a destructive lifecycle with its own
  approval; export/import is a read-only package.
- not_split_because: both share the case identity and data card, but archive
  does not need the tar reader; landing after export keeps the review small.
- landing_order: export/import -> archive/restore/purge.

## Change Focus

- primary owner: `run-protocol` lifecycle, with `deployment` for the archive
  location
- seam: state
- bounded question: can a user remove a case from the active set, get it back,
  or destroy it deliberately, without hand-editing state or touching logs?
- adjacent contracts: `deployment` (case root), `run-protocol` (case identity),
  `distribution` (pack identity)
- evidence seam: a temp case root; archive, list, restore, purge, audit
- not in scope: retention timer, session-log deletion, in-place archive, status
  field
- triggered policies: openspec/policies/evidence-and-claims.md,
  openspec/policies/human-decision-boundaries.md

## Approval

- approver: human: bowhead
- date: 2026-10-27
- decision: approved
- conditions: direct user request to finish the export/archive issue; archive is
  a reversible move, purge is explicit and audited, retention is out of scope
- decision_id: D73

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md` + one `deployment` delta
- discovery entry: `bsim archive` / `bsim restore` / `bsim purge`
- earliest capture layer: the case-root directory move
