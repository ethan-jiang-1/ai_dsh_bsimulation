# Proposal: round8-closeout-proof-truth

## Why

Round 8 hunting (`BUG-1169..1172`, `BUG-1193..1195`) found seven verified closeout/prove-red tooling defects: receipt digests omit tracked root inputs (`.gitignore`, `.nvmrc`, `vendor/README.md`) and gitignored vendor `lib/types/*.d.ts`, ignore file mode bits, `patchPaths` reads hunk content as paths, `writeProveRedMutation` is not section-scoped and rejects valid `* 变异:` / spaced bullets, its generated note can contain a negative word from the card id, and the no-diff closeout fallback runs `test:coverage` instead of `test`.

## 可观察断言

- 入口: `computeCloseoutDigests`, `patchPaths`, `writeProveRedMutation`, `isValidProveRedNote`, `inspectCloseout`.
- 看到: changing an input the suites read changes the matching digest; mode-only changes flip codeDigest; patch parsing ignores hunk content; the mutation writer accepts valid bullet styles inside the evidence section and always writes a valid note; no-diff fallback uses `test`.
- 反例: reverting any single fix turns its named test in `tests/checks/dev/round8-closeout-proof-truth.test.ts` red.

## What Changes

- `tools/dev/closeout-receipt.ts`: `hashFileList` includes file mode bits; unclassified tracked files and gitignored vendor `lib/types/*.d.ts` are added to all three digest sets before hashing.
- `tools/backlog/prove-red.ts`: stateful `patchPaths` (header lines before hunks only); `writeProveRedMutation` uses `section`/`field`, rewrites only the evidence-section mutation line, accepts alternative bullets, and safe-ids negative-word card ids; export `patchPaths`.
- `tools/openspec/archive-change.ts`: export `isValidProveRedNote`.
- `tools/openspec/closeout.ts`: no-diff fail-safe plan runs `verify --strict-warnings` + `test`.
- `tools/dev/README.md`: --full documentation says `test`.
- `tests/checks/dev/round8-closeout-proof-truth.test.ts`, `tests/checks/README.md`.
- 明确不做：不改 `packages/bizsim-pack` 的 shipped surface。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/dev/closeout-receipt.ts`, `tools/backlog/prove-red.ts`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`, `tools/dev/README.md`, `tests/checks/dev/round8-closeout-proof-truth.test.ts`, `tests/checks/README.md`
- Compatibility: digest values for the same tree change (schema-relevant only locally); new digest coverage invalidates old receipts (correct, not a false hit).
- Acceptance: new suite, closeout-receipt / prove-red / closeout / archive-change suites, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1169-closeout-receipt-digest-omits-tracked-inputs`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1170-closeout-receipt-digest-ignores-file-mode`, `BUG-1171-prove-red-batch-patchpaths-content-lines`, `BUG-1172-closeout-receipt-vendor-ignored-types-undigested`, `BUG-1193-write-prove-red-mutation-regex-scope`, `BUG-1194-prove-red-mutation-note-negative-id`, `BUG-1195-closeout-fallback-still-test-coverage`
- why_this_many: All seven cards are one tooling contract family — closeout receipts and the prove-red writer must read the inputs and evidence structure they claim to.
- not_split_because: The receipt digest owner and the prove-red/closeout CLI tooling are one local closeout loop; splitting would duplicate the temp-git fixture and proof harness.
- landing_order: 7 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `tools/dev/closeout-receipt.ts`
- seam: tooling
- bounded question: Do closeout receipts drain every input the lanes read, and does prove-red parse/write card evidence structurally?
- adjacent contracts: `dev/loop`, `openspec/change-ledger`
- evidence seam: `tests/checks/dev/round8-closeout-proof-truth.test.ts`
- not in scope: `packages/bizsim-pack` shipped surface
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-closeout-proof-truth/`
- discovery entry: `_backlog/bugs/BUG-1169..1172, BUG-1193..1195`
- earliest capture layer: tooling in-process specs (`tests/checks/dev/`)
