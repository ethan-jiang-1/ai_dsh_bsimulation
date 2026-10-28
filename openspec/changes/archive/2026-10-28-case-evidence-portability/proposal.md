# Proposal: case-evidence-portability

## Why

Guide 67 states R6: "no absolute path is written into a case". A second-round
probe shows that is false for two bsim-written evidence files: a `publish` FAIL
row in `logs/checks.md` embeds the case's absolute path (the message names the
receipt file), and `TRACE.md` embeds the resolved `$DSH_HOME/sessions` path —
which expands to `/Users/<name>/.dsh/sessions` when `DSH_HOME` is unset. Both
travel in `bsim export`, so a recipient sees the sender's machine layout.

## What Changes

- One `portableCaseText(runDir, text)` helper rewrites the case root to `.`, the
  DSH home to `$DSH_HOME`, and the OS home to `~`.
- `appendCheckLog` and `writeTrace` apply it before writing; thrown errors and
  stdout keep the real path so an operator can still locate the file.
- `run-protocol` requires persisted case evidence to be portable: the same rule
  covers `logs/checks.md` rows and the derived trace. The `$DSH_HOME` / `~`
  tokens stay.
- 明确不做：no change to thrown error text, no export-time scrubbing (the case
  file itself must be clean), no per-gate message rewrite, and no new event
  type or state field.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the case's persisted evidence text; one rule covers
  both artifacts and does not depend on which command produced the row.

### Modified Capabilities

- `run-protocol`: bsim-written evidence in a case uses portable paths.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.mjs`,
  `src/lib/ledger.mjs`, `src/lib/trace.mjs`,
  `tests/lib/gates/publish.test.mjs`, `tests/lib/evidence/trace.test.mjs`,
  `docs/guides/67-dsh-pack-conformance.md`, `docs/design/80-case-data.md`.
- Compatibility: only the persisted text changes; a case exported earlier keeps
  its old rows. No format, schema, or state change.
- Acceptance: a publish FAIL row names `./logs/present.jsonl`; `TRACE.md` names
  `$DSH_HOME/sessions` or `~`; no case file contains the probe's temp path;
  `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-28-case-evidence-portability`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one "persisted case evidence is portable" contract; the check
  log and the derived trace are the same class of text.
- not_split_because: fixing only the check log leaves the trace leak, and the
  other way round; one helper at two write boundaries is the smallest durable fix.
- landing_order: both deltas -> red tests -> helper/ledger/trace -> docs and
  trace row.

## Change Focus

- primary owner: `run-protocol` persisted evidence
- seam: protocol
- bounded question: which text written into a case may name the machine, and
  where is the one place that guarantees it cannot?
- adjacent contracts: `deployment` (case root), `distribution` (export)
- evidence seam: a temp case that fails publish and writes a trace, scanned for
  the case root and the OS home
- not in scope: rewriting gate error messages, export-time scrubbing, historical
  rows
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `src/lib/paths.mjs` helper, called from `ledger.mjs` and
  `trace.mjs`
- discovery entry: `bsim check`, `bsim publish`, `bsim trace --write`
- earliest capture layer: the write that persists evidence into the case
