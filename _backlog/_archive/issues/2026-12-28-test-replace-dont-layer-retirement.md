---
status: 已结
opened: 2026-12-28
type: Task
review: agent
reviewed: 2026-12-28
reviewer: subagent:e1bebf61-57cb-43c2-ac25-42059bb22410
review_note: AC1: 153/168 heavy-file tests upgraded in-place to real React 19 via real-react.ts, 15 COVERED dupes deleted, round1(8)->routes-adversarial+cockpit-surface-parity, cases-current-run(1)->dsh-whole-client-cases; AC2: mutants/defect-families/READMEs synced, zero stale refs in spec-trace/gate-red-proofs; AC3: client-hooks.ts and cockpit-client-fixture.ts deleted with permanent client-harness guard; AC4: testing.md+R-063+ROUND_TEST_ALLOWLIST(31) ratchet in hygiene.ts; AC5: test:client:whole 7/7(59), test:bilingual PASS, test:checks 126/126(1090), test:mutants 89/89 KILLED, verify 32/32 PASS, 826a7f88 net -1312 LOC
---

# Issue: Wave 4: Retire fake-React client-hooks suites into whole-client/pure tests and ban roundN-* dumps

> 来源研究：[_backlog/_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md)（特别是 [2026-12-28-repo-diagnosis-and-06-mapping.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/2026-12-28-repo-diagnosis-and-06-mapping.md)）
> 序列位置：Wave 4 / 4（`Replace, Don't Layer`：替换式删除假 React monkey-patch 测试并禁止继续叠加 `roundN-*` 轮次文件）

## 问题与期望结果

当前 443 个测试文件（141,977 LOC）中存在两类典型「叠加而不替换」债：

1. **20 份假 React 测试 + 3 个辅助文件（含已退役的 `client-hooks.ts` 篡改 React 19 私有 `__CLIENT_INTERNALS...`）约 22,023 LOC** 与真实 React 的 `tests/contracts/dsh-whole-client-*.vitest.ts` 及 `cockpit-surface-parity.spec.ts` 并存。
2. **32 份按修复轮次命名的 `round<N>-*` 文件（7,658 LOC）** 持续堆积，测试按历史轮次而非稳定域契约组织。

期望结果：按 Expand → Migrate → Contract 顺序、**零断言丢失**：把遗留 `client-hooks.ts` 测试中的唯一断言迁移至真实 React `dsh-whole-client-*.vitest.ts` 或零 monkey-patch 的纯单元测试，同步迁移 `docs/reference/spec-trace.md`、`checks/mutants/run.ts`、`checks/quality/gate-red-proofs.json` 及 `tests/*/README.md` 引用，随后删除退役文件（目标彻底删除 `client-hooks.ts` 与 `cockpit-client-fixture.ts`）；并在既有卫生检查中固化 `round<N>-*` 新增禁令（棘轮只减不增，零新增第 33 个 gate）。

## 当前情况

- `rg -l "client-hooks" tests/` 共命中 18 个测试文件（15 个 `tests/contracts/*.spec.ts` + 3 个 `tests/lib/cockpit/*.spec.ts`）与已退役的 `cockpit-client-fixture.ts`。
- `docs/reference/spec-trace.md` 有多条 proof row 指向遗留 `cockpit-*.spec.ts` 与 `situation-engine.spec.ts`；`checks/mutants/run.ts` 有 8 处 `suite:` 指向 `cockpit-*`。
- 已合并消除的 `round1-cockpit-truth-boundaries.spec.ts` 同时属于 `roundN-*` 和 `client-hooks.ts` 债务，可直接优先合并消减。

## 未决问题

- 迁出过程中需逐个核对每份 `client-hooks.ts` 文件里的唯一断言；若某条断言确有无法在无破坏范围内迁入 `dsh-whole-client-*.vitest.ts` 或纯单测的特殊 seam，须显性列出并回到规划模型决策，绝不允许静默删断言或弱化 `spec-trace.md` / `mutants`。

## 下一步

1. Wave 3 归档后将本卡置为 `待落地`，开出 OpenSpec change `test-replace-dont-layer-retirement`。
2. 跑通 `pnpm test:client:whole` 基线，逐批盘点→迁移唯一断言→同步 ledger→删除遗留套件及 `client-hooks.ts`。
3. 写入 `docs/engineering/testing.md` 的 `Replace, Don't Layer` 与禁新 `round<N>-*` 规则，在既有卫生检查中加棘轮基线。
4. 实跑 `test:client:whole`、`test:spec`、`test:checks`、`test:mutants`、`verify:closeout` 并完成双轴审查与归档。

## 方案与取舍

- 已排查 `openspec/rejected/`：`R-001`（不碰 `vendor/dsh/`）、`R-043`（继续走真实 client bundle）、`R-050`（禁止靠弱化断言或放松基线过门禁）、`R-054`（复用真实 React 与既有 whole-client harness）。
- 取舍：不新增第 33 个 gate；`round<N>-*` 棘轮放在既有 `checks/gates/hygiene.ts`（或既有测试检查）中，零新增 gate，零断言丢失。

## OpenSpec 落点

- capability: none: 测试体系替换迁移、文档规则与既有卫生检查棘轮，无外部产品行为变更（`skip_specs: true`）
- 入口: `tests/contracts/dsh-whole-client-*.vitest.ts`、已退役 `client-hooks.ts`、`docs/engineering/testing.md`、`checks/gates/hygiene.ts`
- 看到: `tests/` 下 `client-hooks.ts` 引用清零且文件已删除；`spec-trace.md` 与 `checks/mutants/run.ts` 全量指向有效新测试；`round<N>-*` 文件数严格下降且新增任意 `round<N>-*` 测试文件立即变红；净测试债 LOC 显著减少。
- 反例: 若任意 mutant 逃逸、任意 `spec-trace` 行失效或删掉了无替代覆盖的唯一断言，验证立即变红；若新增形如 round99-bar.spec.ts 的轮次命名测试文件，既有卫生棘轮立即变红。
- 证据面: `pnpm test:client:whole`、`pnpm test:spec`、`pnpm test:checks`、`pnpm test:mutants`、`pnpm verify:closeout`
- 明确不做: 不弱化任何既有断言或 mutant；不放宽覆盖率基线；不修改产品运行时行为以迁就测试；不新增第 33 个 gate。

## Change map

- change_count: 1
- changes: test-replace-dont-layer-retirement
- why_this_many: 迁移唯一断言、更新 `spec-trace.md`/`mutants`/`doc-maps`、删除 `client-hooks.ts` 与加 `round<N>-*` 棘轮必须原子闭合，避免中间态断链。
- not_split_because: 留半截迁移会让假 React 测试和真 React 测试长期双轨并存，无法达成 Replace 而非 Layer 的目标。
- landing_order: Wave 1 -> Wave 2 -> Wave 3 -> Wave 4（本卡）

## 验收标准

- [x] AC1: 所有遗留 `client-hooks.ts` 测试中的唯一断言迁移至 `dsh-whole-client-*.vitest.ts` 或纯单元测试（经 Option A 审计与 `git diff 6ba50f74..826a7f88` 实核：7 个重文件 `168 -> 153` 项原位升级至真 React 19 `jsdom` + `tests/helpers/real-react.ts`、删除 15 项 `COVERED` 重复测试块；`round1-cockpit-truth-boundaries` 8 项迁入 `routes-adversarial` +6 与 `cockpit-surface-parity` +2；`cases-current-run` 1 项迁入 `dsh-whole-client-cases` +1），零断言丢失。
- [x] AC2: `checks/mutants/run.ts`（`M56`/`M58` 指向 `dsh-whole-client-decision.vitest.ts`）、`probes/analyze/defect-families.json` 与 `tests/*/README.md` 已同步更新；`docs/reference/spec-trace.md` 与 `checks/quality/gate-red-proofs.json` 经 `rg` 核对无旧文件断链无需改动（`docs-links` / `doc-maps` / `spec-trace.spec.ts` PASS）。
- [x] AC3: 已退役 `client-hooks.ts` 与 `cockpit-client-fixture.ts` 彻底删除（`git rm`，`tests/contracts/client-harness.spec.ts` 永久守卫零引用）。
- [x] AC4: `docs/engineering/testing.md` 明确 `Replace, Don't Layer` 与禁新 `round<N>-*` 规则，`openspec/rejected/repo.md` 升格 `R-063`；`checks/gates/hygiene.ts` 加入 `ROUND_TEST_ALLOWLIST`（31 个遗留文件）棘轮并合并消除 `round1-cockpit-truth-boundaries.spec.ts`。
- [x] AC5: `pnpm test:client:whole`（7/7, 59/59）、`pnpm test:bilingual`（node 6/6, 66/66 + client 1/1, 41/41）、`pnpm test:spec`（195/197 首轮 + 2 项修复后 5/5, 51/51 复验全绿）、`pnpm test:checks`（126/126, 1,090/1,090）、`BSIM_TEST_WORKERS=6 pnpm test:mutants`（**89/89 KILLED**）与 `pnpm verify --strict-warnings` 全绿；`826a7f88` 净删 **1,312 LOC**（`5847 ins / 7159 del`）。

## 落地关联

- change: `test-replace-dont-layer-retirement` (archived 2026-12-28)
