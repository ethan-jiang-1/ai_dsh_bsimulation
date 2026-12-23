# Tasks

## 1. Stable class key and the shared gate

- [x] 1.1 Red first at the lowest real seam: `tests/checks/backlog/backlog-move.test.ts` and
      `tests/checks/analyze/defect-class.test.ts` assert that a wave-scoped slug, an unregistered
      slug, a placeholder registry row, a ledger-contradicting `第几轮`, a missing escalation asset,
      and a round-3 local patch are all refused — each assertion failed before the gate existed.
- [x] 1.2 `tools/backlog/defect-class.ts`: registry reader (padding-insensitive `bugs` lookup),
      `classSlugProblem`, `resolveClass`, `summarizeClasses`, `roundOrdinal`, `readClassClaim`,
      `classGateErrors`.
- [x] 1.3 Wire `classGateErrors` into `tools/backlog/move.ts` (`修就绪` / `已落修` / `已修`) and
      `checks/gates/openspec.ts` (`checkCardShape`, live bug cards only).

## 2. Read-only aggregator and the report's single reader

- [x] 2.1 `probes/analyze/defect-class.ts` (`show`): per-class cards / rounds / assets, `--card`,
      `--slug`, `--json`; `probe:defect-class` in `package.json`.
- [x] 2.2 `probes/analyze/escape-rate.ts` resolves families through `resolveClass` instead of its own
      copy, so the report and the gate cannot drift.

## 3. Historical backfill (R-050: no archived card is edited)

- [x] 3.1 Classify all 243 archived cards from their own `## 根因`; write the mapping into
      `probes/analyze/defect-families.json` (`families` 50 rows, `bugs` 331 entries), drop the three
      wave-named registered slugs (0 `bugs` entries referenced them).
- [x] 3.2 Assert the invariants on the real repo: every archived card resolves, no class key is
      wave-named, no row is a placeholder, every `bugs` value is registered, and at least 20 classes
      span ≥2 dates.

## 4. Docs and templates

- [x] 4.1 `tools/backlog/templates/bug.md` (the class block), `openspec/methods/bug-fix.md` (step 4b),
      `_backlog/AGENTS.md`, `_backlog/bugs/README.md`, `docs/engineering/dev-loop.md`,
      `probes/analyze/README.md`.

## 5. Sighting

- [x] 5.1 Real entry: `pnpm probe:defect-class --card BUG-910` on the merged registry prints
      `class: host-grammar-parsegap` and the round the card must declare; `pnpm probe:defect-class`
      prints 37 classes and 29 of them recurring on ≥2 dates — the recurrence that was invisible
      under wave-scoped keys.
- [x] 5.2 Falsifier: set a live card's `family` to `round6-shell-guard-parsegap` (or `none`, or an
      unregistered slug, or `第几轮: 1` on a round-3 class) and `pnpm backlog:move … --status 修就绪`
      goes red with the mechanism-named message; restore it and the move succeeds.

## Delivery Record

- 外部行为: a bug card cannot become `修就绪` / `已落修` / `已修` without a registered wave-free defect
  class and a `第几轮` that matches the ledger; `probe:defect-class` reports each class's cards,
  rounds, and defending assets.
- 影响面: `tools/backlog/defect-class.ts`, `tools/backlog/move.ts`,
  `tools/backlog/templates/bug.md`, `checks/gates/openspec.ts`, `probes/analyze/defect-class.ts`,
  `probes/analyze/escape-rate.ts`, `probes/analyze/defect-families.json`, `probes/analyze/README.md`,
  `openspec/methods/bug-fix.md`, `_backlog/AGENTS.md`, `_backlog/bugs/README.md`,
  `docs/engineering/dev-loop.md`, `package.json`, `tests/checks/analyze/defect-class.test.ts`,
  `tests/checks/backlog/backlog-move.test.ts`, `tests/checks/openspec/closeout.test.ts`,
  `tests/checks/openspec/rejected-workflow.test.ts`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift — a card could be classed under a wave label again, or a declared round could
  disagree with the ledger, and nothing would notice.
- 选层理由: the class key is read at the two points that already own the card's state
  (`backlog:move` and the `openspec` gate); one rung lower (a unit test over the parser) cannot see
  that a card actually reached `修就绪` without a class, and one rung higher (a live E2E) would add
  cost without seeing anything new.
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:spec`,
  `pnpm test:docs`, `pnpm openspec:check`, `pnpm lint`, `pnpm typecheck`,
  `pnpm probe:defect-class`, `pnpm probe:escape-rate -- --families`.
- 证据坐标: `tests/checks/analyze/defect-class.test.ts` (9 tests),
  `tests/checks/backlog/backlog-move.test.ts` (13 tests, incl. the recurrence gate),
  `tests/checks/openspec/closeout.test.ts`, `tests/checks/openspec/rejected-workflow.test.ts`.
- 先红检查: `pnpm exec vitest run --config vitest.config.ts --project node tests/checks/backlog/backlog-move.test.ts`
  failed with `bug-a: family missing …` before `classGateErrors` existed; the new
  `tests/checks/analyze/defect-class.test.ts` assertions failed the same way before the module landed.
- 未执行的检查: `pnpm test:e2e` (no `.e2e.ts` file in 影响面), `pnpm test:client:whole`
  (no client file), `pnpm test:mutants` (no pack source), `pnpm test:coverage` (tools/docs-only change).
- 删除项: `_backlog/AGENTS.md` 的旧 `修就绪` 守卫里「cluster 才要求非 `none` 的 kebab-case `family`，solo 不管」这一条被删除——它正是 12-05 记录的 24 小时退化根源（solo 卡永远不分类）；`docs/engineering/dev-loop.md` 里「每波结束登记新 family slug」这条文字职责被删除，换成 `修就绪` 之前的机械前置；`probes/analyze/README.md` 里「不要再加第二份 `bugs` 映射」这句被删除，因为注册表现在就是那份映射。
- 归属文件: `tools/backlog/defect-class.ts`, `tools/backlog/move.ts`,
  `tools/backlog/templates/bug.md`, `checks/gates/openspec.ts`, `probes/analyze/defect-class.ts`,
  `probes/analyze/escape-rate.ts`, `probes/analyze/defect-families.json`, `probes/analyze/README.md`,
  `openspec/methods/bug-fix.md`, `_backlog/AGENTS.md`, `_backlog/bugs/README.md`,
  `docs/engineering/dev-loop.md`, `package.json`, `tests/checks/analyze/defect-class.test.ts`,
  `tests/checks/backlog/backlog-move.test.ts`, `tests/checks/openspec/closeout.test.ts`,
  `tests/checks/openspec/rejected-workflow.test.ts`.

## Deviation Register

- none: the change landed as designed; the card's five open questions were decided in the issue's
  `## 方案与取舍` and the only deferred item (破壁验收 as a second review tier) is recorded there as
  out of scope.
