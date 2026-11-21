# Proposal: cockpit-single-owner

## Why

The `document-only` gate scans only `packages/bizsim-pack/src/lib`, so the cockpit's
`projection.mjs` and `process.mjs` bypass the artifact grammar: they hand-roll three
`.split('|')` table parsers and two raw `validation_verdict` regexes, one of which
(`process.mjs`) truncates the legal verdict `human_review_required` to `human`. They also
carry private `PHASES`/`PHASE_GATES` copies and a `pendingHitl` that drifted from the
ledger's `DECISION_PHASES` (it names `basis_authorize` at `framed` and
`candidate_selection` at `candidates`, while the ledger records them at `basis` and
`reviewed`). `routes.mjs` `finalRoute` checks only the leaf with `lstatSync`, so a
symlinked `deliverables/` parent still serves an outside file. On the client,
`useProcess` has no sequence guard (a stale focus reload can overwrite a newer one) and
blanks `data: null` on a refresh error, `resetSettings` has no generation counter, and
the four async surfaces each hand-roll their own latest-wins logic.

Card: [`2026-11-21-preventive-single-owners`](../../../_backlog/issues/2026-11-21-preventive-single-owners.md).

## 可观察断言

- 入口: the `/bizsim/projection`, `/bizsim/final`, `/bizsim/cases`, and `/bizsim/run-settings` host routes and the four client async surfaces (`useProjection`, `useProcess`, `useCases`, `useSettings`).
- 看到: `pnpm verify` passes with `document-only` scanning `src/cockpit/` (11 raw parsers gone); `human_review_required` reaches both projections intact; `pendingHitl` follows the ledger phases; a symlinked `deliverables/` parent is refused with `code: symlink-final`; out-of-order, late-failure, reset, and remount responses resolve identically across all four surfaces.
- 反例: reintroducing a raw `.split('|')`/verdict regex in `src/cockpit/`, reverting `finalRoute` to a leaf-only `lstatSync`, or dropping the client sequence guard makes the cockpit contract tests and the new wiring mutants (`M18`/`M19`/`M20`) fail red.

## What Changes

- `checks/gates/document-only.mjs`: scan `packages/bizsim-pack/src/cockpit/` in addition to `src/lib/`; `new-case.mjs` routes its two remaining raw writes through `flag: 'wx'` (true bootstrap storage) so `ALLOW` stays `{}`.
- `packages/bizsim-pack/src/cockpit/projection.mjs` and `process.mjs`: read `logs/checks.md`, `decisions/DECISIONS.md`, `assessment/DECISIONS.md`, and `VALIDATE.md` verdict/findings through `document.mjs`/`md.mjs`/`decisions.mjs` and one shared verdict reader, wrapped in non-throwing read-only adapters that record `GrammarError` into `errors[]`; delete the private `PHASES`/`PHASE_GATES` copies; derive `pendingHitl` from `ledger.mjs` `DECISION_PHASES`/`DECISION_OPTIONS`.
- `packages/bizsim-pack/src/lib/ledger.mjs`: export `DECISION_PHASES` and `DECISION_OPTIONS`; `packages/bizsim-pack/src/lib/check.mjs` is the phase-gate source.
- `packages/bizsim-pack/src/cockpit/routes.mjs` (`finalRoute`): route `deliverables/FINAL.md` through `assertContainedPath(run, 'deliverables/FINAL.md', { rejectSymlinks: true })`.
- `packages/bizsim-pack/src/client/`: one reusable latest-wins/generation controller shared by `useProjection`, `useProcess`, `useCases`, and `settings.mjs` (with a `settingsGeneration` counter); rebuild `client.js`.
- `tests/`: cockpit parity + parent-directory symlink tests, and a controlled-Promise interleaving suite over all four async surfaces.
- `checks/mutants/run.mjs`: `M18` (finalRoute containment), `M19` (cockpit VALIDATE verdict/table reading), `M20` (client `useProcess`/controller sequence guard).
- 明确不做：changing the CLI, the release tarball layout, `dsh-llm-replay`, or the browser entry probe; no new gate or ledger.

## Capabilities

### New Capabilities

- none: `cockpit` already exists.

### Modified Capabilities

- `cockpit`: the read routes and the client share one artifact reader and one latest-wins async controller, with `pendingHitl` derived from the ledger and `finalRoute` contained by the shared path check.

## Impact

- Owner files: `checks/gates/document-only.mjs`, `packages/bizsim-pack/src/cockpit/{projection,process,routes,new-case}.mjs`, `packages/bizsim-pack/src/lib/{ledger,md}.mjs`, `packages/bizsim-pack/src/client/{async-guard,store,settings}.mjs` + `client.js` rebuild, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/contracts/cockpit-async-interleaving.spec.mjs`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `docs/spec-trace.md`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut).
- Compatibility: the projection/process shapes are unchanged for valid inputs; a grammatically malformed cockpit document degrades to an `errors[]` row instead of a silent partial parse, while the gates stay fail-closed. The FINAL route now also refuses a symlinked `deliverables/` parent.
- Acceptance: AC4, AC5, AC6, and the cockpit portions of AC7/AC8 from `2026-11-21-preventive-single-owners`; red-before-fix cockpit/interleaving tests go green; `pnpm verify`, `pnpm test`, `pnpm test:coverage`, and `pnpm test:mutants` pass.

## Decomposition

- source_issue: `2026-11-21-preventive-single-owners`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: 按 OpenSpec 能力边界与单 change 门禁上限切分为 3 个垂直切片：1) CLI 边界；2) 文法/载体/`shippedFiles`；3) cockpit 单一拥有者与客户端异步控制器。
- not_split_because: 路由、投影、过程文档与客户端异步控制器同属 `cockpit` 能力，共用同一套只读契约，合在 1 个 change 内一次审完。
- landing_order: `cli-declarative-boundaries` (1/3) → `carrier-grammar-surface-contracts` (2/3) → `cockpit-single-owner` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` and `packages/bizsim-pack/src/client/`
- seam: gate
- bounded question: Is there exactly one reader for a cockpit document, one owner for the HITL phase map, one containment check for FINAL, and one latest-wins async controller for every client surface?
- adjacent contracts: `checks/gates/document-only.mjs`; `ledger.mjs` `DECISION_PHASES`/`DECISION_OPTIONS`; `paths.mjs` `assertContainedPath`; `checks/mutants/run.mjs`.
- evidence seam: `pnpm verify` (document-only gate), real `buildProjection`/`buildProcessDetail`/`finalRoute`, and the rebuilt client bundle.
- not in scope: CLI, release tarball layout, `dsh-llm-replay`, browser entry probe.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.mjs` (grammar) + `packages/bizsim-pack/src/client/async-guard.mjs` (latest-wins) + `packages/bizsim-pack/src/lib/ledger.mjs` (decision phases)
- discovery entry: `checks/gates/document-only.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`
- earliest capture layer: `document-only` gate scan + `assertContainedPath` + the shared async controller before any surface reads/writes
