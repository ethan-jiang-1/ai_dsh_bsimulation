---
status: 已结
opened: 2026-12-22
type: Task
review: agent
reviewed: 2026-12-22
reviewer: subagent:16307200-cafc-411e-afa8-92e6674e5799
review_note: AC1: probes/analyze/closeout.ts + package.json#scripts.probe:closeout + tests/checks/analyze/closeout-probe.test.ts (healthy/empty/known-bad/unreadable/strict exit 1); AC2: checks/gates/process.ts budgets (260/200) + tests/checks/gates/repo-gates.test.ts + tests/checks/verify/verify-entry.test.ts single-truth lane-router.ts parity; AC3: tests/contracts/doc-structure.spec.ts + tests/contracts/README.md retired English suite count, slimmed openspec/methods/bug-fix.md (141 non-empty), issues-to-openspec.md (97 non-empty), docs/engineering/testing.md; AC4: openspec/rejected/repo.md R-061 (17.2KB < 35KB) + probes/analyze/README.md + tests/checks/README.md + INDEX.md, reviewer APPROVED, closed via pnpm closeout -- --apply.
---

# Issue: Closeout Wave 4: add closeout telemetry probe, disclosure/speed budgets, doc slimming, and R-061

## 问题与期望结果

历史上从 11-25 到 12-22 同类收尾问题至少出现 6 次，根本原因是质量有硬棘轮，但收尾速度、治理方法文档体量、单 `.spec` 退化和单一路由一致性没有任何度量、预算或防退化守卫。

期望结果：
1. 交付只读遥测探针 `pnpm probe:closeout`（拟建 probes/analyze 下的 closeout.ts），度量收尾墙钟、收据命中率、`verify` 耗时与慢 `.spec` 软预算、纯流程提交占比。
2. 装上三条永久反退化守卫：`checks/gates/process.ts` 为 `openspec/methods/bug-fix.md` 与 `issues-to-openspec.md` 设披露预算；`verify-entry.test.ts` 锁死 `pre-push` / `verify-closeout` / `closeout` 共用 `lane-router.ts` 且纯 tools 不跑 `test:coverage`。
3. 做真正的治理减脂：退役 `tests/contracts/doc-structure.spec.ts` 中 `tests/contracts/README.md` 手拼英文数字计数测试；瘦身 `bug-fix.md`、`issues-to-openspec.md`、`testing.md` 并消除自相矛盾条款。
4. 在 `openspec/rejected/repo.md` 晋升 `R-061`，永久封禁无分档本地 closeout、工作树隔离锁误阻只读验证以及把机器可派生事实做成手抄散文字段。

## 当前情况

- `openspec/methods/bug-fix.md` 525 行、`issues-to-openspec.md` 253 行、`docs/engineering/testing.md` 306 行，存在多处与 `AGENTS.md` 重复及新旧契约矛盾。
- `tests/contracts/doc-structure.spec.ts` 仍校验 `tests/contracts/README.md` 中的英文拼字数量词（`twenty`..`seventy`），而 `doc-maps.ts` 的 `table: true` 已完整覆盖 1:1 映射。
- 2026-12-13 至 2026-12-22 的 429 次提交中，纯流程/台账/文档提交占 `51.5%`。
- 目前没有任何探针汇总 `closeout` 墙钟与预算告警。

## 未决问题

无（方案已在 2026-12-22 根治蓝图中拍板）。

## 下一步

Wave 3 归档后移至 `待落地`，通过 `pnpm openspec:new closeout-metabolism-and-budget-guard --issue 2026-12-22-closeout-metabolism-and-budget-guard --domain repo --no-spec` 落地，经独立 reviewer 复核后通过 `pnpm closeout` 归档。

## 方案与取舍

已排查 `openspec/rejected/repo.md` 与 `openspec/triggers.md`：
- **R-051**：拟建 probes/analyze 下的 closeout.ts 属 `show` 面（默认只出报表 exit 0，`--strict` 才裁决 exit 1），不写状态。
- **R-058**：继续遵守披露预算与词汇表；`openspec/rejected/repo.md` 控制在 35 KB 硬上限内。
- **R-049**：单个内聚的“治理代谢 + 遥测 + 反退化棘轮” change。
- **R-052 / R-053**：不放松任何现有质量基线，新探针附带 `known-bad` 超预算合成 fixture 测试。
- **R-001**：`vendor/dsh` 严格只读。

## 验收标准

- AC1: 拟建 probes/analyze 下的 closeout.ts（`pnpm probe:closeout`）支持 `--json`、`--days <N>`、`--strict`，报告 closeout 墙钟中位/最大、收据命中率、`verify` 耗时与软预算（25s）、慢 `.spec` 与软预算（15s）、纯流程提交占比；拟建 closeout-probe.test.ts 包含正常与超预算 `known-bad` 合成 fixture。
- AC2: `checks/gates/process.ts` 强制 `openspec/methods/bug-fix.md <= 260` 非空行与 `issues-to-openspec.md <= 200` 非空行（附负测试）；`tests/checks/verify/verify-entry.test.ts` 强制验证 `pre-push.ts`、`verify-closeout.ts`、`closeout.ts` 共用 `lane-router.ts` 且 tools-only 计划不含 `test:coverage`。
- AC3: 退役 `tests/contracts/doc-structure.spec.ts` 中的英文拼字数量校验并更新 `tests/contracts/README.md`；瘦身 `bug-fix.md`、`issues-to-openspec.md`、`testing.md`（保留所有契约锚点测试通过，零矛盾条款）。
- AC4: `openspec/rejected/repo.md` 新增 `R-061` 并通过 `doc-contract.spec.ts` 连续性及 35 KB 体积校验与 `pnpm openspec:rejected --domain repo`；`probes/analyze/README.md`、`tests/checks/README.md` 更新；经独立 `subagent:<id>` 复核并通过 `pnpm closeout` 归档。

## Change map

- change_count: 1
- changes: closeout-metabolism-and-budget-guard
- carried_by: none
- why_this_many: 遥测探针、预算守卫、治理文档减脂与 `R-061` 宪章固化共同构成防止第 7 次复发的免疫层。
- not_split_because: 同一“长远防复发”契约与一次 `pnpm closeout` 归档验收，拆开只会增加多余的治理开销。
- landing_order: 1/1

## 落地关联

- change: `closeout-metabolism-and-budget-guard` (archived 2026-12-22)
