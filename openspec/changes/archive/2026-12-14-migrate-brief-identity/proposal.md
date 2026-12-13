# Proposal: migrate-brief-identity

## Why

`bsim migrate-case` rebuilds `state.json`, `RUN.md`, `RUN_RECORD.md`, and `CURRENT.md` under the new identity but copies `panel/brief.md` verbatim, so the migrated copy's panel brief still names the source `run_id` and fails `--gate panel` (BUG-746). The rewrite must follow the same label grammar the gate reads (case-insensitive, not a fenced example).

## 可观察断言

- 入口: `bsim migrate-case <src> <dst>` on a reviewed case with a filled panel whose brief names `- Run: case-run`.
- 看到: the copy's brief says `- Run: case-migrated` and the copy passes `--gate panel`; the source is byte-identical; a case without `panel/brief.md` migrates without creating one.
- 反例: reverting the rewrite leaves `- Run: case-run` and the copy fails the panel gate; a lowercase `- run:` line is missed by a case-sensitive rewrite.

## What Changes

- `migrate.ts` rewrites only the `- Run:` label line of the staged `panel/brief.md`, case-insensitively and outside code fences, through the contained atomic writer.
- 明确不做: no regeneration of the brief's other fields, no change to `migrate-case`'s source handling or to the panel gate.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `tests/cli/commands.spec.ts`
- Compatibility: a case without a brief migrates as before; the source keeps its identity and bytes.
- Acceptance: `tests/cli/commands.spec.ts` (the named regression, plus source-byte and no-brief boundaries), `pnpm backlog:prove-red BUG-746`.

## Decomposition

- source_issue: `BUG-746-migrate-case-leaves-stale-panel-brief-run-id`
- change_count: 1
- this_change: `migrate-brief-identity`
- carried_issues: none
- why_this_many: one write (rebinding a migrated copy's identity) in one owner.
- not_split_because: nothing else shares the rule.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`
- seam: protocol
- bounded question: does a migrated copy carry the identity its own gate reads?
- adjacent contracts: `run/lifecycle` migrate, `artifacts/expert-panel` brief binding
- evidence seam: the real `migrate-case` handler over a real reviewed case
- not in scope: the brief's content, the panel gate's rules, export/import
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`
- discovery entry: `bsim migrate-case`
- earliest capture layer: CLI handler (`tests/cli/commands.spec.ts`)
