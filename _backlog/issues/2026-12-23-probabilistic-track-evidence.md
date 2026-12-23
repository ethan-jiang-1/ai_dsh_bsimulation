---
status: 推敲中
opened: 2026-12-23
type: Task
---

# Issue: 概率轨道证据：保留失败 transcript、inconclusive 带与模型可见资产的最低证据声明

> 来源研究：[recurring-bug-prevention](../research/2026-12-23-recurring-bug-prevention/README.md)（根因 R5；实测：[2026-12-23-ledger-evidence.md](../research/2026-12-23-recurring-bug-prevention/2026-12-23-ledger-evidence.md) §7）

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

1. **transcript 留存的体积与保留策略**：只留失败 trial、留全部，还是留最近 N 次？`runtime/` 是
   gitignored，是否够用？
2. **inconclusive 带的定义**：固定阈值，还是按 n 与 `pass^k` 区间？n=3 是否需要把 `repeat` 提到 5+？
3. **最低证据声明放哪里**：`openspec/methods/` 新增一节、Delivery Record 字段，还是
   `docs/engineering/evaluation.md`？注意 R-054 禁止把它变成阻塞门禁。
4. **本卡现在做，还是等有 key 的 eval 能进 CI 之后再谈？**（当前台账证据 5/243。）

## 下一步

1. 用户回答上述 4 问 → 定 `## Change map`。
2. 若选「等 CI」，本卡可先只落 transcript 留存——最小改动、收益最大、无争议。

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

## 验收标准

- `AC1`: `probes/eval` 在失败（或按未决问题 1 决定的范围）时保留原始 transcript，并在一次真实失败
  trial 上验证事后可复核（记录路径与复核方式）。
- `AC2`: 报告与 `compareEvalRuns` 有显式 inconclusive 带，n=3 的点估计不再被当作可阻塞信号；配
  先红单测（`tests/checks/eval/`）。
- `AC3`: 模型可见资产改动的最低证据声明落地为**记录要求**（不是门禁），并在一次真实 prompt / skill
  改动上被回答；R-054 与 `CHARTER.md` §14 不被违反。
- `AC4`: `pnpm verify --strict-warnings`、`pnpm test:checks`、`pnpm probe:eval -- --self-check`、
  `pnpm openspec:check` 全绿；零 `vendor/dsh/` 改动。

## Change map

- change_count: pending
- changes: none
- why_this_many: 预计落 1 个 `skip_specs: true` 变更；具体数量在未决问题 1–4 回答后定
- not_split_because: transcript 留存与 inconclusive 带同属「eval 报告可信度」，分开落会各自不完整
- landing_order: 3/3
