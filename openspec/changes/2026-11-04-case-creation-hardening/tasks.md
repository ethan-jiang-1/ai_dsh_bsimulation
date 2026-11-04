# Tasks

## 1. Red tests

- [ ] 1.1 `tests/cli/init-workspace.test.mjs`: invalid slug against a fresh
  workspace exits non-zero and leaves no `runs/` — check: the new test fails on
  the current tree and passes after the reorder.
- [ ] 1.2 `tests/cli/init-workspace.test.mjs`: invalid slug against an existing
  run set leaves the marker and `.gitignore` byte-identical — check: same.
- [ ] 1.3 `tests/cli/init-workspace.test.mjs`: two concurrent inits of one slug
  produce exactly one case and no loser residue — check: one winner, valid
  `state.json`, no extra `case-*`.
- [ ] 1.4 a new `adopt.test.mjs` under `tests/lib/case/`: `copyCaseInto` with a
  throwing `cp` leaves no target and no staging directory — check: red before
  D3, green after.

## 2. Shared case-input rules

- [ ] 2.1 Add `case-create.mjs` under `packages/bizsim-pack/src/lib/` with
  `CASE_SLUG`, `assertCaseSlug`, `defaultCaseSlug`, `assertRunType`,
  `ensureRunsDir`, and `writeRunSetMarker` — check: unit tests or the CLI tests
  exercise each; no second `RUN_TYPES` literal remains.
- [ ] 2.2 `commands/lifecycle.mjs`: use the shared rules and validate before
  `ensureRunsDir` — check: 1.1/1.2 green; the valid-create test still passes.
- [ ] 2.3 `src/cockpit/new-case.mjs`: import the shared slug/run-type/`runs/`
  preparation; keep the claim protocol — check: `tests/lib/cockpit/new-case.test.mjs`
  passes unchanged.

## 3. Staged adopt

- [ ] 3.1 Add `case-adopt.mjs` under `packages/bizsim-pack/src/lib/` with
  `copyCaseInto` (staging, verify, migration record, rename, cleanup) — check:
  1.4 green and the adopt CLI tests unchanged.
- [ ] 3.2 `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs` uses it;
  `--move` runs only after the rename — check: `tests/cli/adopt.test.mjs` all
  green.

## 4. Contract and docs

- [ ] 4.1 Add the `deployment` delta requirement and its scenarios — check:
  `pnpm openspec:check`.
- [ ] 4.2 Add one row to `docs/spec-trace.md` pointing at the test that proves
  the new requirement — check: `pnpm test` (spec-trace guard).
- [ ] 4.3 One `docs/decisions.md` entry for the creation-rules owner and the
  marker asymmetry — check: `pnpm verify` (`terms`/`docs-links`) and the
  decision index shape.
- [ ] 4.4 Fill the Delivery Record with what actually ran; name unrun checks.

## Delivery Record

- 外部行为: 见 spec delta：拒绝的 `bsim init` 不再创建 run set；`bsim adopt`
  经 staging 后才可见。
- 影响面: `init`/`adopt`/cockpit 的创建输入规则与 `adopt` 复制路径；无 schema
  或状态字段变化。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 尚未执行；change 刚创建，红测试待写。
- 未执行的检查: `pnpm test`、`pnpm verify`、并发测试与故障注入测试在落地前执行。

## Deviation Register

- none: 无偏离；落地时如有回退，按 Stop conditions 记录。
