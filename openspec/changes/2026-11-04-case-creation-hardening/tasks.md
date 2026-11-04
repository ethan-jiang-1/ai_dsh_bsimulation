# Tasks

## 1. Red tests

- [x] 1.1 `tests/cli/case-creation.test.mjs`: invalid slug against a fresh
  workspace exits non-zero and leaves no `runs/` — check: red on the old tree
  (residue observed), green after the reorder.
- [x] 1.2 `tests/cli/case-creation.test.mjs`: invalid input against an existing
  run set leaves the marker and `.gitignore` byte-identical — check: green.
- [x] 1.3 `tests/cli/case-creation.test.mjs`: two concurrent inits of one slug
  produce exactly one case and no loser residue — check: three runs, one winner
  each.
- [x] 1.4 a new `adopt.test.mjs` under `tests/lib/case/`: `copyCaseInto` with a
  throwing `cp` leaves no target and no staging directory — check: red before
  D3 (module absent), green after.

## 2. Shared case-input rules

- [x] 2.1 Add `case-create.mjs` under `packages/bizsim-pack/src/lib/` with
  `CASE_SLUG`, `assertCaseSlug`, `defaultCaseSlug`, `assertRunType`,
  `ensureRunsDir`, and `writeRunSetMarker` — check: the CLI/cockpit/adopt tests
  exercise each; no second `RUN_TYPES` literal remains.
- [x] 2.2 `commands/lifecycle.mjs`: use the shared rules and validate before
  `ensureRunsDir` — check: 1.1/1.2 green; the valid-create test still passes.
- [x] 2.3 `src/cockpit/new-case.mjs`: import the shared slug/run-type/`runs/`
  preparation; keep the claim protocol — check: `tests/lib/cockpit/new-case.test.mjs`
  passes unchanged.

## 3. Staged adopt

- [x] 3.1 Add `case-adopt.mjs` under `packages/bizsim-pack/src/lib/` with
  `copyCaseInto` (staging, verify, migration record, rename, cleanup) — check:
  1.4 green and the adopt CLI tests unchanged.
- [x] 3.2 `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs` uses it;
  `--move` runs only after the rename — check: `tests/cli/adopt.test.mjs` all
  green.

## 4. Contract and docs

- [x] 4.1 Add the two `deployment` delta requirements and their scenarios —
  check: `pnpm openspec:check`.
- [ ] 4.2 Add two rows to `docs/spec-trace.md` pointing at the tests that prove
  the new requirements — check: `pnpm test` (spec-trace guard); this lands in
  the archive commit because the rows only become legal after the delta merges.
- [x] 4.3 One `docs/decisions.md` entry for the creation-rules owner and the
  marker asymmetry — check: `pnpm verify` (`terms`/`docs-links`) and the
  decision index shape.
- [x] 4.4 Fill the Delivery Record with what actually ran; name unrun checks.

## Delivery Record

- 外部行为: 拒绝的 `bsim init` 不再创建 run set 或改动已有 run set；`bsim adopt`
  经 staging 校验后才可见，失败不留 `case-*`。
- 影响面: `init`/`adopt`/cockpit 的创建输入规则、`adopt` 复制路径、两个模块
  map（`src/README.md`、`tests/lib/README.md`）与 D102；无 schema 或状态字段变化。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test`（950/950 pass）；`pnpm verify`（15 gates PASS，
  新文件 staged 后）；`node --test tests/cli/case-creation.test.mjs
  tests/lib/case/adopt.test.mjs ...`（17 pass）；并发 suite 连续 3 次通过；
  `pnpm openspec:check` PASS。
- 未执行的检查: `pnpm test:coverage` 未跑（本 change 不新增产品分支以外的覆盖
  floor 变化）；`openspec:index` 未跑（无归档）；spec-trace 两行在 archive 后
  补上并重跑 `pnpm test`。

## Deviation Register

- adopted: `bsim adopt` now also writes the run-set `.gitignore` (shared
  `ensureRunsDir`), which the old command did not. Basis: one run-set
  preparation; the target case bytes are unchanged. Landing place: this change.
  No other deviation.
