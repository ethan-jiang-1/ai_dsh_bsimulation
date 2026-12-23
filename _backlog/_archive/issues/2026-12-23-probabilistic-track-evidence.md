---
status: 已结
opened: 2026-12-23
type: Task
review: agent
reviewed: 2026-12-23
reviewer: subagent:review-change-c
review_note: Reviewed by subagent:review-change-c APPROVED after 2 review rounds (commits acb05a25, e6a9695e, then nit fix 24823adb). AC1: probes/eval/run.ts writeTrialTranscript + transcript report row, tests/checks/eval/eval-runner.test.ts; AC2: probes/eval/stats.ts wilsonInterval/fisherLowerTail/flipSignificance, tests/checks/eval/eval-stats.test.ts (3/3->2/3 inconclusive, 5/5->0/5 blocks, count-less reports inconclusive), --compare exit 3; AC3: docs/engineering/evaluation.md + openspec/policies/agent-eval-and-harness.md state the model-visible evidence declaration (a record requirement); AC4: pnpm verify PASS 32 gates (1 pre-existing archive warning), pnpm test:checks 945/947 with 2 pre-existing failures, pnpm probe:eval -- --self-check PASS 23 slices, pnpm openspec:check PASS.
---

# Issue: 概率轨道证据：保留失败 transcript、inconclusive 带与模型可见资产的最低证据声明

> 来源研究：[recurring-bug-prevention](../../research/2026-12-23-recurring-bug-prevention/README.md)（根因 R5；实测：[2026-12-23-ledger-evidence.md](../../research/2026-12-23-recurring-bug-prevention/2026-12-23-ledger-evidence.md) §7）

## 问题与期望结果

### 问题

1. **模型可见资产改动只需过静态门禁。** `tools/dev/lane-router.ts:127` 把
   `packages/bizsim-pack/**` 整体路由到 `pack` 档（`verify --strict-warnings` + `test:spec` +
   `test:e2e`），**没有 eval 档**；唯一硬门禁是 `surface-source` 的字节快照
   （`surface-source.ts:28-46`）——正是 `openspec/policies/agent-eval-and-harness.md:68-69` 点名的
   「static byte diffs alone」。
2. **eval 失败样本事后不可复核。** trial 目录在 `finally` 里 `mat.cleanup()` 删除
   （`probes/eval/run.ts:804-806`），报告只留派生字段（`run.ts:931-943`）。
3. **无方差 / 无 inconclusive。** `probes/eval/*.ts` 对 `variance|bootstrap|wilson|inconclusive|noise`
   零命中；`summarizeSliceTrials` 只给点估计（`stats.ts:281-308`）；n=3 时点估计近乎二值，而
   `compareEvalRuns` 把任何核心翻转都当阻塞（`stats.ts:459-467`）。
4. **无预注册门槛**：`conditionalNfr` 算了不比较。
5. **无 key 时 `SKIP` 且 exit 0**（`run.ts:875-882`），不在 `.github/workflows/release-canary.yml`；
   `openspec/methods/` 全目录零次提到 eval / preset / skill / prompt。

### 必须说清楚的边界

当前 bug 供给 **88% 在产品确定性代码**（213/243 张卡的 `## 修复关联` 指向 `packages/bizsim-pack`），
只有 **5 张**卡碰模型可见资产（`presets/` / `skills/` / `scaffold/`）。所以本卡是**风险形状**而不是
当前主因，**不应挤占**另两张卡的排期；它的价值是避免下一次在模型可见资产上出大事时仍然只有字节
快照作证据。

### 期望结果

1. 失败 trial 的原始 transcript 留存，事后可复核。
2. eval 报告显式承认噪声：有 inconclusive 带，n=3 的点估计不被当作可阻塞的信号。
3. 模型可见资产改动有一道**最低证据声明**（记录要求，不是阻塞门禁）：改动 `presets/` / `skills/`
   且影响工具面或流程指令时，附 `pnpm probe:eval -- --self-check` 与一次有 key 的切片结果，或显式
   记为 `未执行` 并说明。

## 当前情况

- `probes/eval` 已有且比外部 playbook 更严的部分：`repeat >= 3` 强制（`stats.ts:131-134`）、
  `passAtK`/`passPowK` 精确无偏估计（`stats.ts:35-82`）、No-op 必失败 + Gold 必通过
  （`run.ts:594-628`）、oracle 自检 5 个反向用例（`oracle.ts:770-850`）、2 条 over-refusal 反例、
  3 条 metamorphic 变体、全确定性 oracle（无 judge 实现）。
- 盘上只有两次报告：`runtime/evals/2026-11-29T09-50-02-openrouter`、
  `runtime/evals/2026-11-29T10-18-37-openrouter`（单例、n=3）。
- `openspec/policies/agent-eval-and-harness.md` 是 `role: guidance only`；`CHARTER.md:105-108` 把
  L3.5 detector 定为 `pnpm probe:eval -- --self-check`，并写明 with-key eval 是 credential-gated
  `SKIP`。
- 模型可见资产规模：5 个 preset patch + 9 个 `SKILL.md` + scaffold，合计约 2000 行。

## 未决问题

已由本轮自行判定（依据见 `## 方案与取舍`）：

1. **只留失败 trial 的原始 transcript**，写到 `<report dir>/transcripts/<caseId>-trial-<n>.jsonl`，
   report 行用相对 `transcript` 指路。`runtime/` gitignored，够用；全留会把每次 run 变几十 MB。
2. **inconclusive 带 = 单侧 Fisher exact p > 0.05**（`SIGNAL_ALPHA`）。n=3 时 3/3→2/3 是 p=0.5
   → inconclusive；3/3→0/3 恰为 p=0.05 → 仍可阻塞；球门线是「样本量够了才谈显著」。不把 `repeat`
   提到 5+（下界仍是 3，多跑是离开噪声带的办法）。minefield 与 metamorphic 分歧仍是零容忍。
3. **最低证据声明写进 `docs/engineering/evaluation.md`**（+ `openspec/policies/agent-eval-and-harness.md`
   一条），措辞为「Delivery Record 记录：self-check + 一次有 key 切片或显式 `未执行`」。记录要求，
   不是门禁（R-054）。
4. **现在做**：只做不依赖 key 的两件（transcript 留存 + inconclusive 带）与文档声明；有 key 的
   eval 仍 credential-gated。

## 下一步

1. 1 个 `skip_specs: true` 变更（`probes/eval/*` 与两份文档），落地后独立复核再归档。
2. 依赖：无（不依赖前两张卡；`CHARTER.md` §14 与 `R-054` 的约束照旧）。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/repo.md`（R-054 n=1 / 同族 judge / 并行 harness、
> R-053 基线诚实）、`openspec/triggers.md`（T-023 L4 人工走查、T-027 录制的 tool-calling 场景）、
> `openspec/policies/agent-eval-and-harness.md`、`CHARTER.md` §14。

1. **不做异厂商盲评 / LLM judge**：无 judge 实现（`grep judge probes/eval/run.ts` 零命中），R-054
   禁止同族自评当阻塞门禁，12-14 引用的上游证据显示跨厂商换模型无额外增益。
2. **不做考场词禁令**：目录就叫 `probes/eval`；实测 23 个 `case.json` 的候选可见 `prompt` /
   `initialFiles` 无元词（仅 4 条含普通英文 pass/fail）。若要收窄成规则，应限定为「候选可见输入
   不得含元词」，不搬目录。
3. **不把声明变成阻塞门禁**：`agent-eval-and-harness.md` 是 guidance only，R-054 禁止 n=1 当
   ship gate；在有 key 的 eval 能进 CI 之前，只能是记录要求。
4. **不做 A/B/C 文档消融**：模型可见资产仅约 2000 行，删减收益低于机制成本。
5. **不做 transcript 全量留存**：只留失败 trial（见未决问题 1）。写盘发生在 `mat.cleanup()` 之前，
   因为 cleanup 会把 trial 目录连 session log 一起删掉。
6. **inconclusive 是一条**判决**，不是 pass**：`--compare` 在只剩 inconclusive 翻转时打
   `INCONCLUSIVE` 并 exit 3（0=pass，1=blocked）；`EvalComparison.inconclusiveFlips` 记 caseId、
   baseRate、candidateRate、pValue。`summarizeSliceTrials` 同时给 95% Wilson 区间
   （`passRateLow`/`passRateHigh`），n=3 的点估计不再冒充结论。
7. **没有 trial count 的旧报告无法判定**：`n`/`passedCount` 缺失时按 inconclusive 处理
   （不能算 pass）。`asRunCase` 因此把这两个字段从 report 读进来。

## 验收标准

- `AC1`: `probes/eval` 在失败（或按未决问题 1 决定的范围）时保留原始 transcript，并在一次真实失败
  trial 上验证事后可复核（记录路径与复核方式）。
- `AC2`: 报告与 `compareEvalRuns` 有显式 inconclusive 带，n=3 的点估计不再被当作可阻塞信号；配
  先红单测（`tests/checks/eval/`）。
- `AC3`: 模型可见资产改动的最低证据声明落地为**记录要求**（不是门禁，写进
  `docs/engineering/evaluation.md` + `agent-eval-and-harness` 政策）；本变更自己不碰 model-visible
  资产，其 Delivery Record 明确写「未执行 / n/a」；R-054 与 `CHARTER.md` §14 不被违反。
- `AC4`: `pnpm verify --strict-warnings`、`pnpm test:checks`、`pnpm probe:eval -- --self-check`、
  `pnpm openspec:check` 全绿；零 `vendor/dsh/` 改动。

## Change map

- change_count: 1
- changes: probabilistic-track-evidence
- why_this_many: 一个 `skip_specs: true` 治理变更，落在 `probes/eval/*` 与两份评估文档
- not_split_because: transcript 留存与 inconclusive 带同属「eval 报告可信度」，分开落会各自不完整
- landing_order: 3/3

## 落地关联

- change: `probabilistic-track-evidence` (archived 2026-12-23)
