# Proposal: defect-class-real-escalation

## Why

`tools/backlog/defect-class.ts` currently enforces a structural anti-pattern: for every non-`mutant` escalation it requires `升格资产` to match a test file under `tests/`, rejecting real production/gate/tool/probe owner files even when `升格: single-owner`, while allowing `升格: input-space-matrix` to pass indefinitely at rounds 3, 4, and 5. In the Round-4 forensic audit, 51/65 hot-window bugs were round 3–5 recurrences and 55/65 closed on `input-space-matrix` (only 2/65 on `single-owner`), accumulating brittle `roundN-*` tests. Meanwhile, opening speculative static bug-hunt waves without an observed failure kept feeding that loop. This change closes the pseudo-escalation loophole, codifies the observed-failure admission bar, internalizes 3 fast-closeout lessons into `docs/engineering/dev-loop.md`, and retires the redundant `round8-defect-class-truth` suite into `tests/checks/analyze/defect-class.test.ts`.

## 可观察断言

- 入口: `pnpm openspec:check` / `classGateErrors` in `tools/backlog/defect-class.ts`
- 看到: 第 2 轮允许 `input-space-matrix` 指向 `tests/`；第 3 轮及以上拒绝 `input-space-matrix`（提示须改用结构化或生成式升格）；`升格: single-owner` 强制要求 `升格资产` 指向 `packages/bizsim-pack/{src,scripts}/`、`checks/`、`tools/` 或 `probes/` 下的真实源码 owner 文件（拒绝 `tests/` 与 `docs/`）；`openspec/methods/bug-fix.md` 与 `_backlog/AGENTS.md` 固化实测失败准入门；`docs/engineering/dev-loop.md` 固化 3 条本地提速与依赖解析经验；原 round8-defect-class-truth 的 7 条独有用例并入 `tests/checks/analyze/defect-class.test.ts` 并从 `ROUND_TEST_ALLOWLIST` 移除
- 反例: 在未改动的 `tools/backlog/defect-class.ts` 上运行新增用例 → 第 3 轮 `input-space-matrix` 错放、`single-owner` 指向 `checks/gates/pack.ts` 错杀、`single-owner` 指向 tests/a.spec.ts 错放（均红）

## What Changes

- `tools/backlog/defect-class.ts`: add `TEST_ASSET_RE`, `OWNER_SOURCE_ASSET_RE`, and `ROUND3_ESCALATIONS`; cap `input-space-matrix` at round 2 (`actual >= 3` refused); require `OWNER_SOURCE_ASSET_RE` for `single-owner`, `OWNER_SOURCE_ASSET_RE || TEST_ASSET_RE` for `mutant`, and `TEST_ASSET_RE` for `input-space-matrix` (round 2) / `fault-matrix` / `pbt` / `differential-oracle`.
- `openspec/methods/bug-fix.md` (<= 260 non-empty lines), `_backlog/AGENTS.md` (<= 55 non-empty lines), and `tools/backlog/templates/bug.md`: add the Observed-Failure Admission Bar (no speculative static bug-hunt waves), round-2 `input-space-matrix` cap, and `single-owner` source-file rule.
- `docs/engineering/dev-loop.md`: record 3 internalized lessons under `## Fast landing cadence` (`env -u CI` + `BSIM_TEST_WORKERS=2`, review before single `verify:closeout`, and `createRequire(package.json)` instead of scanning `.pnpm` version prefixes).
- Migrate all 7 unique tests from the retiring round8-defect-class-truth suite into `tests/checks/analyze/defect-class.test.ts`, add AC4 escalation tests, delete the retired file, remove it from `ROUND_TEST_ALLOWLIST` in `checks/gates/hygiene.ts`, update `tests/checks/README.md`, and clean/tick Issue 1 AC1–AC6.
- 明确不做：不改 `vendor/dsh`、`packages/bizsim-pack/`、产品 spec/prompt/skill、`probes/eval/`、`tools/backlog/frontmatter.ts`；不新增 gate；不改写已归档卡片（`R-050`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/backlog/defect-class.ts`, `tools/backlog/templates/bug.md`, `openspec/methods/bug-fix.md`, `_backlog/AGENTS.md`, `docs/engineering/dev-loop.md`, `checks/gates/hygiene.ts`
- Compatibility: archived bug cards remain frozen (`R-050`); live cards in `调查中` stay unaffected; round-2 `input-space-matrix` remains legal.
- Acceptance: Issue 1 AC4–AC6 (`tests/checks/analyze/defect-class.test.ts`, `pnpm verify:closeout`, independent dual-axis review).

## Decomposition

- source_issue: `2026-12-29-round4-dev-yaml-and-real-escalation`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 (`dev-yaml-single-owner`, archived) replaced dev shadow YAML scanners; Change 2 closes the `defect-class.ts` pseudo-escalation loophole, records the observed-failure admission bar, and retires the redundant round8-defect-class-truth test file.
- not_split_because: `defect-class.ts`, its method/template/backlog docs, and the migrated `defect-class.test.ts` assertions enforce one cohesive escalation contract.
- landing_order: 2/2 after archived `dev-yaml-single-owner` (closes Issue 1 at archive).

## Change Focus

- primary owner: `tools/backlog/defect-class.ts`
- seam: gate
- bounded question: Does `classGateErrors` enforce round-2 capping on `input-space-matrix` and real source-owner files for `single-owner` without breaking `R-050` or existing round-2/test-level escalations?
- adjacent contracts: `R-050` (frozen archives), `R-063` (`roundN-*` test subtraction), `checks/gates/process.ts` line budgets (`_backlog/AGENTS.md <= 55`, `openspec/methods/bug-fix.md <= 260`), `tests/contracts/doc-contract.spec.ts` required needles.
- evidence seam: `tests/checks/analyze/defect-class.test.ts` + `checks` closeout lane (`verify:fast` + `test:checks` + `test:docs`).
- not in scope: `vendor/dsh`, `packages/bizsim-pack/`, `probes/eval/`, `tools/backlog/frontmatter.ts`, new gates.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/backlog/defect-class.ts`
- discovery entry: `pnpm openspec:check` / `pnpm probe:defect-class`
- earliest capture layer: L0 (`tests/checks/analyze/defect-class.test.ts`)
