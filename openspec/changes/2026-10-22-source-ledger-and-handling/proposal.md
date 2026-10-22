# Proposal: 2026-10-22-source-ledger-and-handling

## Why

A Basis row currently stores `source_ref` as free text, so a BP claim, a URL, a
human statement, and a model guess look the same. There is no source hash,
readiness, or sensitivity; the analyst and critic can fetch the web; and
`basis_digest` covers only `BASIS.md` + `basis.json`. A D-ID can cite a source
that was never read, and a restricted source can leave the machine.

## What Changes

- Add `basis/sources.json` (machine) and `BASIS.md` `## Sources` (human) with
  `SRC-*` ids, kind, locator, owner, SHA-256/`not_available`, readiness, and
  sensitivity. `init` seeds `SRC-1` for the BP.
- Add a `## Coverage` table (`required|useful` × `available|partial|missing`) and
  require a route for every required/missing row.
- A v2+ Basis row’s `source_ref` must resolve to a known `SRC-*`; any `SRC-*`
  token in a D-ID evidence cell must resolve. The settled-readiness rule is I5.
- Add a standalone `sources` gate (`min_schema: 2`) and include it in the
  `simulated` advance set; a legacy run skips it, never PASS.
- Include `basis/sources.json` in `basis_digest` when present; a changed ledger
  after freeze fails.
- Remove `tool-web` from the analyst and critic presets; add a host
  `tools/pre-execute` guard that denies web tools when the run has a
  `restricted`/`secret` source.
- 明确不做：no full knowledge library, no encryption/ACL, no bounded research
  batch (I9), no D-ID status/readiness rule (I5), no project tree.

## Capabilities

### New Capabilities

- none: `simulation-basis` already owns the Basis and its data handling.

### Modified Capabilities

- `simulation-basis`: source identity, readiness, sensitivity, coverage, digest,
  and the egress rule.

## Impact

- Owner files: `src/lib/gates/sources.mjs` (new), `gates/basis.mjs` (read the
  ledger), `digest.mjs`, `init.mjs`, `state.mjs` (`RUN_SCHEMA_VERSION = 2`),
  `check.mjs` (`sources`, `min_schema`), presets, `src/index.js`, `src/hitl/egress.mjs`
  (new), `basis/BASIS.md`/`sources.json` templates, `basis` skill, run manual,
  design/guides, tests.
- Compatibility: new runs are v2; v0/v1 runs are legacy and skip the `sources`
  gate; the old Basis gate still runs. No migration.
- Acceptance: the ledger, resolution, secret/restricted, coverage, digest, and
  egress are covered by keyless tests; `pnpm verify`, `pnpm test`,
  `pnpm openspec:check` stay green.

## Decomposition

- source_issue: `2026-10-22-source-ledger-and-handling`
- change_count: 1
- why_this_many: source identity, readiness, sensitivity, coverage, digest, and
  egress are one data-handling contract.
- not_split_because: a ledger without resolution is unused; resolution without
  the ledger is impossible; the guard is the enforcement of the same rule.
- landing_order: 1/1

## Change Focus

- primary owner: `simulation-basis`
- seam: gate
- bounded question: can every Basis claim name a real, readiness-labelled,
  sensitivity-labelled source without letting restricted bytes leave?
- adjacent contracts: `run-protocol` (digest/advance), presets (tool face),
  `docs/design/30` and the `basis` skill.
- evidence seam: `tests/lib/sources.test.mjs` and `tests/lib/egress.test.mjs`.
- not in scope: I9 research plan/approval, I5 D-ID status, knowledge library,
  encryption/ACL.
- triggered policies: none: no policy file applies; this is the
  `simulation-basis` source contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/gates/sources.mjs`,
  `packages/bizsim-pack/src/lib/digest.mjs`,
  `packages/bizsim-pack/src/lib/init.mjs`,
  `packages/bizsim-pack/src/index.js`,
  `packages/bizsim-pack/presets/`, run templates, `docs/`.
- single home: `openspec/specs/simulation-basis/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-source-ledger-and-handling.md`
- earliest capture layer: a keyless test in `tests/lib/sources.test.mjs`
