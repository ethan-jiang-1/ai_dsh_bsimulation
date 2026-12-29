---
status: 已结
opened: 2026-12-29
type: Task
review: agent
reviewed: 2026-12-29
reviewer: subagent:c125de20-e1ea-432d-b02c-c005316f77e3+9ed63bf6-0156-4cc0-9338-bc1bc5ab7fc5
review_note: AC1: openspec/changes/archive/2026-12-29-openspec-gate-ceremony-trim/design.md + checks/gates/openspec.ts (-537 LOC); AC2: checks/gates/hygiene.ts (ROUND_TEST_ALLOWLIST 31->11, -64.5%) + 17 retired roundN suites; AC3: 6 padding suites deleted after public-seam migration (tests/ net -4,768 LOC, baseline-guard PASS); AC4: docs/engineering/dev-loop.md (T-028 periodic subtraction cadence); AC5: pnpm verify:closeout (32/32 + 377/377, 3,728/3,728) + pnpm test:mutants (89/89 killed, 0 survived, zero baseline loosening) + dual-axis subagent reviews APPROVED
---

# Issue: Round 4 Track 4：openspec.ts 纯表演校验减法与 roundN/凑数测试实质退役

> 来源研究：[2026-12-29-what-and-eval-round4-bug-engine-remediation](../research/2026-12-29-what-and-eval-round4-bug-engine-remediation/README.md)

## 问题与期望结果

仓库元治理代码（`checks/` + `tools/` + `probes/` + `tests/checks/`）达 **86,202 LOC**（产品 `src+scripts` 的 1.18 倍、全部 `openspec/specs/` 2,732 LOC 的 **31.5 倍**），`tests/` 总量达 **141,043 LOC**：Wave 4 只冻结了 31 个 `roundN-*` 波次测试（7,228L）而未实质退役，V8 覆盖率停用（`R-053`）后仍留存 6 份覆盖率/内部实现凑数套件（4,066L），`checks/gates/openspec.ts`（2,156L）中混杂大量零产品保护价值的模板表演校验。

期望：**基于逐函数护产品映射裁剪 `checks/gates/openspec.ts` 与 `tests/checks/gates/openspec-flow.test.ts` 的纯表演校验（守死 9 类核心护产品/宪章检查与 `protected` 人工审批）；按 Expand–Migrate–Contract 实质消化 `roundN-*`（降至 <= 12 文件，净减 >= 60%）与纯覆盖率/内部凑数测试（净减 >= 2,000 LOC）；并在 `docs/engineering/dev-loop.md` 固化 `T-028` 周期减法节奏。**

## 当前情况

- 截至本卡立项前，`checks/gates/hygiene.ts` 的 `ROUND_TEST_ALLOWLIST` 锁定 31 个 `roundN-*` 文件（Track 1 预计删 2 项，Track 2 预计删 1 项，剩余由本卡实质收口）。
- `openspec/specs/` 共 20 份 spec / 175 条需求 / 2,732 LOC；`checks/gates/openspec.ts` 2,156 LOC，`tests/checks/gates/openspec-flow.test.ts` 1,825 LOC。
- `tests/helpers/real-react.ts` 的 11 个套件（17,884L）已使用真 React 19 + jsdom，非已证实坏账，本卡不动。

## 未决问题

- 无。护产品保留底线与减法量化验收标尺已由 Owner 定案。

## 下一步

1. 在 Track 1–3 全部归档后，先执行 `pnpm openspec:new openspec-gate-ceremony-trim --issue 2026-12-29-round4-governance-and-test-subtraction --no-spec`，落地 AC1 并经独立 subagent 审查后归档（不加 `--issue`）。
2. 再执行 `pnpm openspec:new test-debt-real-subtraction --issue 2026-12-29-round4-governance-and-test-subtraction --no-spec`，落地 AC2–AC5（同步跑 `pnpm test:mutants` 证明零基线松动），经独立 subagent 审查后关闭归档本卡。

## 方案与取舍

- 已核对 `openspec/rejected/repo.md`（`R-047`, `R-048`, `R-049`, `R-050`, `R-052`, `R-053`, `R-061`, `R-063`）、`CHARTER.md` §4/§7/§11/§14 与 `openspec/triggers.md`（`T-028`）—— 无冲突。
- **`openspec.ts` 保留硬底线**：绝不弱化 `skipSpecsRuntimeErrors`、`conformsToErrors`、`seamProofErrors`、`impactReconciliationErrors`、`mainSpecHealthErrors`、`deltaPollutionErrors`、`removedRequirementErrors`、`designRejectedErrors`、`closeoutLaneEvidenceErrors` 及 `protected` 人工审批。只在 `design.md` 列出逐项 before/after 对照后裁剪零产品保护价值的冗余历史分支、重复占位符正则与纯模板格式校验。
- **严守 `Replace, Don't Layer`**：绝不丢弃任何独有行为断言；每份待删测试必须先将有效公开 Seam 断言迁回所属领域主套件、验证全绿后再删整文件并缩减 `ROUND_TEST_ALLOWLIST`。

## OpenSpec 落点

- capability: none: 仓库门禁减法与测试资产实质退役（skip_specs: true）
- 入口: `pnpm openspec:check`（`checks/gates/openspec.ts`）；`pnpm verify:fast`（`checks/gates/hygiene.ts` 的 `ROUND_TEST_ALLOWLIST`）；`pnpm test:spec` / `pnpm test:checks` / `pnpm test:mutants`
- 看到: `checks/gates/openspec.ts` 与 `tests/checks/gates/openspec-flow.test.ts` 净行数实质下降且全部护产品门禁与反例继续红绿咬合；`ROUND_TEST_ALLOWLIST` 从 31 项实质压降（累计净减 >= 60% 存量 `roundN-*` 文件），废弃覆盖率/内部凑数套件迁出独有断言后删除，`tests/` 净行数可度量下降；`docs/engineering/dev-loop.md` 固化 `T-028` 周期减法对账步骤
- 反例: 违反任一保留的产品保护检查（如 `skip_specs` 改 shipped pack、`run-gates` 指向内部 helper、`影响面` 缺文件、无人类批准改 `protected`）仍必红；变异基线 `pnpm test:mutants` 不得松动（守死 `R-053` / `baseline-guard`）
- 证据面: `tests/checks/gates/openspec-flow.test.ts`、`checks/gates/hygiene.ts`、`pnpm verify:fast`、`pnpm openspec:check`、`pnpm test:spec`、`pnpm test:checks`、`pnpm test:mutants`
- 明确不做: 不弱化 `CHARTER.md` §4/§7/§11/§14 任何一条产品保护不变量；不松动 `checks/mutants/baseline.json` 或 `checks/quality/complexity-budget.json`（守死 `R-053`）；不删除使用真 React 19 + jsdom 的 `tests/helpers/real-react.ts` 套件；不改产品运行时代码

## 验收标准

- [x] AC1: 在 `openspec-gate-ceremony-trim` 的 `design.md` 给出 `checks/gates/openspec.ts` 逐项「保留（护产品/宪章）vs 裁剪（零产品保护仪式）」清单；裁剪后 `checks/gates/openspec.ts` 与 `tests/checks/gates/openspec-flow.test.ts` 净 LOC 实质下降（目标合计净减 >= 500 LOC），且 9 类核心护产品/宪章检查（`skipSpecsRuntimeErrors`、`conformsToErrors`、`seamProofErrors`、`impactReconciliationErrors`、`mainSpecHealthErrors`、`deltaPollutionErrors`、`removedRequirementErrors`、`designRejectedErrors`、`closeoutLaneEvidenceErrors` 及 `protected` 人工审批）100% 保持咬合。
- [x] AC2: 对 `ROUND_TEST_ALLOWLIST` 剩余的 `roundN-*` 文件逐个完成独有断言审计，将有效公开 Seam 断言迁回对应领域主套件后整文件删除并同步缩减 `checks/gates/hygiene.ts` 的 `ROUND_TEST_ALLOWLIST`，使全仓 `roundN-*` 存量从 31 文件降至 <= 12 文件（净减 >= 60%）。
- [x] AC3: 对非 `checks/` 的 6 份覆盖率/内部实现凑数套件（如 `defensive-coverage.spec.ts`、`defensive-coverage-client.spec.ts`、`lock-internals.spec.ts` 等共 4,066L）完成行为价值审计，将有效公开 Seam 断言迁回领域主套件后删除纯覆盖率凑数文件（净减 >= 2,000 LOC），且不松动任何基线（`baseline-guard` 绿）。
- [x] AC4: 在 `docs/engineering/dev-loop.md` 补入 `T-028` 定期减法对账节奏（每轮大里程碑扫描并退役过时 spec / 门禁 / 脆测），让减法成为常态机制。
- [x] AC5: 两个 change 均通过独立 subagent 审查，`pnpm verify:fast`、`pnpm openspec:check`、`pnpm test:spec`、`pnpm test:e2e`（如受影响）、`pnpm test:checks` 与 `pnpm test:mutants` 全绿（零基线松动）。

## Change map

- change_count: 2
- changes: openspec-gate-ceremony-trim, test-debt-real-subtraction
- why_this_many: 门禁仪式瘦身与测试资产 Expand-Migrate-Contract 退役分属两个独立验证面，分开落地可将单变更 diff 与回归半径控制在可审区间
- not_split_because: openspec.ts 的裁剪与它的 flow 测试裁剪必须原子同步；roundN-* 与凑数测试退役同属 Replace-Don't-Layer 减法收口且共享一次全量 mutant/spec 核验
- landing_order: Track 1–3 归档后落地；1) openspec-gate-ceremony-trim → 2) test-debt-real-subtraction

## 落地关联

- change: `openspec-gate-ceremony-trim` (archived 2026-12-29)
- change: `test-debt-real-subtraction` (archived 2026-12-29)
