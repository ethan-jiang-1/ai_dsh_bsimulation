---
status: 已结
opened: 2026-12-14
type: Task
review: agent
reviewed: 2026-12-15
reviewer: subagent:p4-rev
review_note: PASS (subagent:p4-rev). AC1: checks/mutants/run.ts M63..M80, --files/--changed-since, tests/lib/run/failure-rerun.e2e.ts M23 fix, checks/mutants/baseline.json 80/80 killed; AC2: checks/quality/baseline-guard.ts & tests/checks/gates/baseline-guard.test.ts lint-ruleset/retired guard, tests/checks/verify/local-gates.test.ts GATE_LIST<=32; AC3: checks/quality/coverage-baseline.json 806->769 with host<=8, docs/engineering/testing.md updated, pnpm verify/test:coverage/test:checks/spec/e2e/evidence/client:whole/probe:eval/surface-audit PASS; zero src/ or vendor/dsh/ edits.
---

# Issue: Close high-risk 0-mutant blindspots, harden baseline-guard, cap GATE_LIST<=32, and ratchet coverage hotspots

> 来源研究：[single-agent-harness-borrowing](../../research/2026-12-14-single-agent-harness-borrowing/README.md)（实证矩阵：[empirical-experiments-and-action-matrix.md](../../research/2026-12-14-single-agent-harness-borrowing/empirical-experiments-and-action-matrix.md)）

## 问题与期望结果

### 问题

1. **62 个变异体存在严重盲区（Exp 5）**：当前 `checks/mutants/run.ts` 集中覆盖解析/写文件工具，而在 `egress.ts` 仅 1 个变异体、在 Phase 1–3 新增/高危运行面（`role-guard.ts` / `typed-tools.ts` / `retry-breaker.ts` / `state.ts` / `ledger.ts`）均为 **0 个变异体**；且缺少按改动文件筛选变异体的本地快速入口。
2. **`checks/quality/baseline-guard.ts` 尚未把 `checks/quality/lint-ruleset.baseline.json` 纳入相对 git base 的单向防降级对比**（也未在基线守护层纵深断言已退役的 `no-unknown-casts.baseline.json` 不得复活）；`GATE_LIST` 已达 32 道，缺少防止元治理继续无上限膨胀的硬冻结守护。
3. **热点覆盖率宽容债待随新测试压降**，且需要把“冻结旧 `makePluginCtx` 假桩新增交互测试、一律导向 `dsh-whole-client-*.vitest.ts`”写入 `docs/engineering/testing.md` 制度。

### 期望结果

1. **高危 `0-mutant` 补盲（严守 `CHARTER.md` §4 / `R-052` 公共接缝）**：在 `checks/mutants/run.ts` 增补 16–20 个覆盖 `egress.ts`、`role-guard.ts`、`typed-tools.ts`、`retry-breaker.ts`、`state.ts`、`ledger.ts` 的变异体，全部指向公共入口测试（`tests/hitl/*`、`tests/lib/host/*`、`tests/lib/run/*`、`tests/cli/*`），重录 `checks/mutants/baseline.json` 实现 `0 survivors`。
2. **Opt-in 定向变异模式（不破坏 `R-053` `pre-push`）**：为 `checks/mutants/run.ts` 增加 `--files <p1,p2,...>` 与 `--changed-since <ref>` 参数供手工快跑定向变异（禁止与 `--record-baseline` 连用），保持 `tools/dev/pre-push.ts` 既有快车道避免 `cleanTree` 卡死日常 push。
3. **防掏空与门禁封顶**：将 `checks/quality/lint-ruleset.baseline.json` 接入 `checks/quality/baseline-guard.ts` 单向基线对比（并纵深断言已退役的 zero-debt `no-unknown-casts.baseline.json` 不得复活，配 `tests/checks/gates/baseline-guard.test.ts` 先红单测）；在 `tests/checks/verify/local-gates.test.ts` 增加 `GATE_LIST.length <= 32` 硬冻结断言；保留 `node-next-types` 与 `export-jsdoc`。
4. **覆盖率热点压降与测试制度落地**：补齐 `ledger.ts`/`state.ts`/`case-ops.ts` 及 Phase 1–3 新增文件覆盖测试，实际下调 `checks/quality/coverage-baseline.json` 中 `maxUncovered` 总量；在 `docs/engineering/testing.md` 明确冻结旧 `makePluginCtx` 假桩新增交互。

## 当前情况

- `runtime/reports/verify/latest.json` 实测 `pnpm verify:fast` 并发墙钟耗时仅 `3.42 s`：`node-next-types`（`2.64 s` 异步）与 `static-shapes`（`2.37 s`）/`lint`（`2.18 s`）并发执行，`export-jsdoc`（`0.53 s`）完全隐藏在并行窗口内，两门禁为 `code-discipline.md` R6 刚落地保障，因此**保留不动**。
- `checks/mutants/baseline.json` 当前固定 `total: 62, killed: 62, survivors: []`。

## 未决问题

- none（已在二轮复审中纠正原 `I4` 并发计时误判与原 `I5` `cleanTree`/diff 假阳性风险）。

## 下一步

通过 `pnpm openspec:new mutant-blindspots-baseline-guard-and-gate-cap --issue 2026-12-14-mutant-blindspots-baseline-guard-and-gate-cap --no-spec` 开设维护型变更（严禁修改 `packages/bizsim-pack/src/`），完成全部补盲、基线重录、CI 全量验证与独立复核后归档。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/repo.md`（`R-030`、`R-048`、`R-049`、`R-052`、`R-053`）、`openspec/rejected/cockpit.md`（`R-046`）、`CHARTER.md` §4 / §11 / §14 / §15。

1. **明确否决旧 `I4`（退役 `export-jsdoc` + 降级 `node-next-types`）**：基于 `latest.json` 并发墙钟实证（3.42s），拆掉两道刚于 `b6c70be4` 按 R6 落地的门禁仅省约 0.3s 墙钟却破坏发包类型/文档防线；改以 `GATE_LIST.length <= 32` 冻结膨胀代替倒退拆除。
2. **变异筛选做成 opt-in `--files`/`--changed-since`，不塞入 `pre-push.ts`**：因 `run.ts` 强制 `cleanTree(scopePaths)`，塞进 `pre-push` 会违背 `R-053` 并在未提交工作区卡死推送。
3. **用 `checks/quality/lint-ruleset.baseline.json` 单向基线校验（并守住已退役 `no-unknown-casts` 零债不复活）代替脆弱的 diff 删行统计**：避免误伤合法测试重构与整合，且确保所有新增变异体均严格使用公共接缝（符合 `CHARTER.md` §4 与 `seamProofErrors`）。

## 验收标准

- `AC1`: `checks/mutants/run.ts` 新增 16–20 个覆盖 `egress.ts`、`role-guard.ts`、`typed-tools.ts`、`retry-breaker.ts`、`state.ts`、`ledger.ts` 的公共接缝变异体，新增 `--files` / `--changed-since` 过滤参数并配单测，`pnpm test:mutants` 与重录后的 `checks/mutants/baseline.json` 达成 `total >= 78, killed === total, survivors: []`（先红后绿 + `seamProofErrors` 零报错）。
- `AC2`: `checks/quality/baseline-guard.ts` 接入 `checks/quality/lint-ruleset.baseline.json` 单向防降级/删规则校验（并断言已退役 `no-unknown-casts` 零债基线文件不得重建），在 `tests/checks/gates/baseline-guard.test.ts` 具备先红单测；`tests/checks/verify/local-gates.test.ts` 落地 `GATE_LIST.length <= 32` 冻结断言；保留 `node-next-types` 与 `export-jsdoc`。
- `AC3`: 为热点模块及 Phase 1–3 新增文件补齐边界测试后，下调 `checks/quality/coverage-baseline.json` 未覆盖上限总和，`docs/engineering/testing.md` 落地冻结旧 `makePluginCtx` 假桩说明；全套 `pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants && pnpm test:client:whole && pnpm probe:eval -- --self-check && pnpm probe:surface-audit && pnpm openspec:check` 全绿，经独立子代理复核通过后归档。

## Change map

- change_count: 1
- changes: mutant-blindspots-baseline-guard-and-gate-cap
- carried_by: none
- why_this_many: 1 repo governance/testing maintenance change (`skip_specs: true`) covering mutants, baseline-guard, gate ceiling freeze, and coverage ratchets without touching shipped `packages/bizsim-pack/src/`
- not_split_because: All items verify and harden the repo quality floor together and settle atomically with one `baseline.json` and `coverage-baseline.json` ratchet
- landing_order: 4/4

## 落地关联

- change: `mutant-blindspots-baseline-guard-and-gate-cap` (archived 2026-12-15)
