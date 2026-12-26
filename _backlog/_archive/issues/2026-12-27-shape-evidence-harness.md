---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:a8299dca-c210-43bf-9dd6-9627f63a032c
review_note: AC1: probes/eval/organic.ts + probes/eval/skill-read.ts + tests/checks/eval/eval-organic-and-explain.test.ts (eval-organic-and-explain); AC2: probes/eval/blind-ab.ts + probes/e2e/runtime-hygiene.ts + tests/checks/eval/eval-blind-ab.test.ts + tests/checks/e2e/runtime-hygiene.test.ts (eval-blind-ab-and-e2e); AC3: checks/gates/document-only.ts + checks/mutants/run.ts (M81-M89 KILLED) + tests/contracts/dsh-whole-client-cases.vitest.ts + tests/contracts/dsh-whole-client-decision.vitest.ts (repo-test-debt-and-mutants); AC4: tools/openspec/review-binding.ts + tools/openspec/closeout.ts + checks/release/page-evidence.ts + tools/backlog/research-archive.ts + tests/checks/openspec/closeout.test.ts (closeout-review-binding)
---

# Issue: 仓内证据底座：Eval 自然轨与盲审、测试/变异体减债与评审绑定

> 2026-12-27 合并自 2 张 `推敲中` 旧卡（已归档，见 `## 吸收`）：
> [w2](../_archive/issues/2026-12-26-shape-w2-organic-eval-explain-and-blind-ab.md)、[w4](../_archive/issues/2026-12-26-shape-w4-test-debt-mutants-and-review-binding.md)。
> 研究：[2026-12-26-shape-issue-consolidation-audit](../research/2026-12-26-shape-issue-consolidation-audit/README.md) · Design：[evidence-harness design](../research/2026-12-26-shape-issue-consolidation-audit/2026-12-27-shape-evidence-harness-design.md)。

## 问题与期望结果

repo-side 的证据工具本身不够可信：

1. **Eval 仍会喂题 / 有空档**：现有 29 条切片有喂题与天花板效应，无真实经营者的 `organic` 自然提问轨；`probes/eval/run.ts` 缺 `--pack-dir`/`--variant`/`--ablate`/`--pilot`、单 trial 崩溃隔离（ITT vs per-protocol）、跨 trial spread（中位数/IQR/稳定性桶/`limiter` 归因）、live transcript 技能读取核真；无「Schema 合法但可能胡说」的人类成对盲审 A/B 导出包。
2. **E2E 子进程/端口**：`probes/eval/run.ts` 与 `probes/e2e/` 有子进程组清理漏口、watchdog 直接 `process.exit(1)`、非原子端口分配、跨平台 Chrome 探测、空 `workspaceChip` 漏拦。
3. **测试债**：`dsh-whole-client-cases.vitest.ts` / `-decision.vitest.ts` 渗入 `makePluginCtx` 桩；18 套（~19.6k 行）monkey-patch React 19 的假 hook 套件；5 套正则匹配提示词散文的测试。
4. **0-mutant 盲区**：`presets/` + `cordis.patch.yml`、`probes/eval/{oracle,stats,fixtures}.ts`、`src/shared/**`；`src/client` 变异体未跑在真 `dsh-whole-client-*.vitest.ts` / `dom-replay.ts` 上；`checks/` 变异体的 baseline 过期提示。
5. **吞错盲区**：`document-only.ts` 存量 62 处空 `catch {}`、6 处 `catch { continue }`、7 处字符串哨兵返值，及新增 `.catch(() => ...)` / 未收窄 `response.json()`。
6. **评审不可绑**：`closeout` 归档未绑 `codeDigest`/`git patch-id`；`review-packet` 缺结构化 `Attention`/`Dropped`；`page-evidence.ts` 未绑 UI 内容哈希；`closeoutLaneEvidenceErrors` 仍匹配 `tasks.md` 散文子串；研究归档缺 `pnpm research:archive <slug>` 脚本。

期望：Eval 有一条不污染旧 `evalSetSha` 的自然轨 + 可审计的盲审包；repo-side 测试/变异/评审的账是诚实且可机械核对的。

## 当前情况

- Wave 0.1 已修 `--compare` manifest/negative-control、物化卫生与偷窥 Minefield（BUG-1203–1206）；`self-check` 29/29 全绿。
- Wave 0.2 已修 prove-red 的 `dom-replay` 客户端重建（BUG-1207）；`mutants/run.ts` 仍需对称补客户端重建。
- Owner 决议：**并行新建 organic 轨**（旧 29 条不动）；一期只做**人类成对盲审导出**，不做 LLM Judge（R-054）；`document-only.ts` 存量做只降不升冻结、新 `.catch()/response.json()` 零新增；同意 `codeDigest`/`patch-id` 绑定 + `Attention`/`Dropped`。

## 未决问题

- Design 已定（见 design）：organic 的 `evalSetSha` 独立计算、blind 包 schema、18 套测试的迁移批次、mutant 预算。
- 仍需 owner：是否按 Change map 开始推（此 spine 全部 skip_specs / repo-side，无 protected）。

## 下一步

按 `landing_order`：`closeout-review-binding` → `eval-organic-and-explain` → `eval-blind-ab-and-e2e` → `repo-test-debt-and-mutants`。先做低风险高 ROI 的 `closeout-review-binding`。

## 方案与取舍

- 遵循 R-054：一期只做人类成对盲审导出包；不把 Eval 设阻塞 ship gate。
- 遵循 R-046：真实 Chrome/DSH 探针留在 `probes/e2e/`，不并入 `pnpm test`。
- 遵循 R-047 / R-057：不另建 `decisions.tsv`；探索草稿放 `_backlog/research/<thread>/candidates/`。
- 不新增第 33 道门禁（`document-only.ts` 扩展既有门禁）。
- 不做一次性大爆炸测试减债，按改动热度分批。

## OpenSpec 落点

- capability: `none: probes/eval/, probes/e2e/, tests/, checks/, tools/ are repository-side harnesses`（skip_specs）
- 入口: `pnpm probe:eval -- --track organic`, `--pilot`, `--ablate`, `--export-blind-ab`, `probes/e2e/`, `checks/gates/document-only.ts`, `checks/mutants/run.ts`, `tools/openspec/closeout.ts`, `pnpm research:archive`
- 看到: 双轨并行可比；ITT/per-protocol + spread/limiter 输出完整；盲审包隐去 arm；零孤儿进程；吞错只降不升；评审后再改代码自动判失效
- 反例: `organic` 污染旧 `evalSetSha`；单 trial 崩溃中断整批；blind 导出泄漏 arm 身份；新空 `catch {}` 绕过棘轮；评审后改代码仍能通过 closeout
- 证据面: `tests/checks/eval/`, `tests/checks/e2e/`, `tests/checks/gates/`, `tests/checks/quality/`, `tests/contracts/dsh-whole-client-*.vitest.ts`, `pnpm probe:eval -- --self-check`
- 明确不做: 一期不做 LLM Judge；不把 Eval 设为阻塞 gate；不一次性大改 19.6k 行测试或清零 62 处存量 catch；不新增第 33 道门禁

## 验收标准

- AC1: 并行 `organic` 轨道落地，旧 29 条 `evalSetSha` 保持独立可比；`--pack-dir`/`--ablate`/`--pilot`、ITT/per-protocol、spread/limiter 均有确定性单测。
- AC2: 人类成对盲审 A/B 导出包隐藏变体身份、附独立答案键；子进程超时可回收整个进程组。
- AC3: `document-only.ts` 冻结存量 62/6/7，拦截新增 `.catch(() => ...)` / 未收窄 `response.json()`；4 个 0-mutant 盲区补齐首批 KILLED；`makePluginCtx` 从 whole-client 移除，假 React 套件至少首批热点迁移。
- AC4: `closeout` 绑定 `codeDigest`/`git patch-id`；`review-packet` 输出 `Attention`/`Dropped`；`pnpm research:archive` 可自动 `git mv` + 双索引更新。

## Change map

- change_count: 4
- changes: eval-organic-and-explain, eval-blind-ab-and-e2e, repo-test-debt-and-mutants, closeout-review-binding
- why_this_many: 4 个独立证据面：Eval 自然轨与指标（probes/eval）、盲审与 e2e 卫生（probes/e2e）、测试/变异体债（tests/**）、评审哈希绑定（tools/checks）——全部 `skip_specs`，但落地面互不依赖
- not_split_because: 同属 repo-side 证据底座，无 product contract；一张 issue 装完
- landing_order: closeout-review-binding → eval-organic-and-explain → eval-blind-ab-and-e2e → repo-test-debt-and-mutants

## 吸收

- [2026-12-26-shape-w2-organic-eval-explain-and-blind-ab](../_archive/issues/2026-12-26-shape-w2-organic-eval-explain-and-blind-ab.md) — Eval 自然轨、explain、盲审、E2E
- [2026-12-26-shape-w4-test-debt-mutants-and-review-binding](../_archive/issues/2026-12-26-shape-w4-test-debt-mutants-and-review-binding.md) — 测试减债、0-mutant 补盲、吞错棘轮、评审绑定

## 落地关联

- change: `closeout-review-binding` (archived 2026-12-27)
- change: `eval-organic-and-explain` (archived 2026-12-27)
- change: `eval-blind-ab-and-e2e` (archived 2026-12-27)
- change: `repo-test-debt-and-mutants` (archived 2026-12-27)
