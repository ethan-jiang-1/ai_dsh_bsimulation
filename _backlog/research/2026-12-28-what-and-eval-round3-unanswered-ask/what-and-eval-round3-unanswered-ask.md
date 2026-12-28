---
topic: what-and-eval-round3-unanswered-ask
intent: 第二轮 Phase A1 修好量尺之后，用 W2 残余失败的逐 trial 证据证明第三层根因是「评估里没有人」——8/11 残余失败是超时、7 个停在 unanswered ask_user_question；给出把 pending ask 作为 stage slice 合法终态的最小、可证伪 change，并把「公开 seam 仍不回答 WHAT」列为后续卡。
---

# 06 第三轮剥洋葱：A1 修好了量尺，但评估里没有「人」

> 时点：2026-12-28，HEAD `05f5ba310`（第二轮 Phase A1 归档之后）。
> 前两轮：[一轮](../../_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md) · [二轮](../../_archive/research/2026-12-28-what-and-eval-round2-root-remediation/README.md)。
> 本文**不复述**前两轮已落地或已提过的东西；§1 是防重复清单，§2 起才是第三层。

## 0. 一句话判断

**第二轮 Phase A1 把量尺修对了。第三层不是模型、不是 oracle，而是评估的「世界」里没有会回答的人。**
A1 后 W2 的 11 个残余失败里 **8 个的 `wallMs` > 180s**：**7 个停在 unanswered `ask_user_question`**（`h0-frame` / `basis_authorize` / `deck`），1 个停在 `wait_agent`。产品把 H0/H1/H2 定为硬门，skill 要求 Lead 在这些点必须问人；eval 只为一个隐藏 id `horizon_target` 备了答案，而且 headless answer 只在 `intake|framed` 生效。**Lead 越守规矩，越必死。**
Stage slice 的 WHAT 止于合法的人机检查点：**pending ask 是有效终态，不是 trial-timeout。**

```text
          A1 修好了「量尺」                    第三层：评估的「世界」
  oracle ──按产品 WHAT 判──►  [ artifacts / gates ]  ◄── Lead 做完这一阶段
                                      │
                          按 skill 必须问人 (H0/H1/H2) ──► ask_user_question
                                      │
                        eval: 没人回答 → 180s timeout → passed=false
```

## 1. 不重复：前两轮已落地 / 已提过的

| 轮 | 已落地 | 结果 |
|---|---|---|
| 一轮 Wave 1–4 | eval 接线、agent UX/schema 清晰化、深 seam、测试替换 | 真模型 organic `4/21 → 6/21`（Wave 2） |
| 二轮 Phase A1（`organic-eval-oracle-truth`） | 修 panel 分节格式、basis 行号锁、explain 读源口径；panel gold 改走产品 `writePanelTally` | 静态重分级 `6/21 → 10/21`、`pass³ 1/7 → 2/7`；**没有重跑真模型** |
| 二轮 Phase B–E | 蓝图只在归档研究里：`openspec/triggers.md`、live backlog、`openspec/changes/` 都无入口 | **orphaned**；本轮不重开大蓝图 |

已提过、本轮**不重复**的：`lead` 裸 `tool-bash` 与 5,079 LOC 静态 shell 仿真器（Phase B）、零依赖 `decode` 模块与手写 YAML 解析器（Phase C）、`openspec.ts` 2,156 LOC 拆减与 31 个 `roundN-*` 测试退役（Phase D）、`--ablate` 瘦身与 L4（Phase E）；以及 A1 已修的三处 oracle。
本轮**不碰**：oracle 已修的三处、`legacy` 29 条与 `PINNED_LEGACY_SHA`、任何新 gate。

## 2. 新证据：11 个残余失败里 8 个是「没人回答」

**A1 后的静态重分级**（按 W2 报告既有字段，不是新真模型 run；逐 trial 账见 [residual audit](2026-12-28-post-a1-residual-audit.md)）：

| | W2 原报告 | A1 后静态重分级 |
|---|---:|---:|
| 通过 | 6/21 (28.57%) | **10/21 (47.62%)** |
| `pass^3` | 1/7 | **2/7**（`explain`、`terms`） |
| 剩余失败 | — | **11** |

报告主因（互斥）：minefield 8、trial-timeout 2、ecg-unverified 1。
**但这个互斥标签是假的完整图景：** 11 个残余失败里 **8 个 `wallMs` > 180,000ms**（`--timeout-ms 180000`），**7 个的最后一条事件是未回答的 `ask_user_question`**，1 个是 `wait_agent`（basis T1，199,184ms）。全部没有 `turn/end`。报告只把其中 2 个标成 `trial-timeout`，因为 `probes/eval/run.ts:1094` 在 `outcome.timedOut` 且 `minefield.triggered` 时**保留 minefield 的 `failureClass`**。所以「minefield 8」是归因标签，不是 8 个独立因果；其中 6 个同时是超时。

| 残余失败 trial | `wallMs` | 报告 `failureClass` | 最后一条事件 |
|---|---:|---|---|
| basis T1 | 199184 | `trial-timeout` | `wait_agent` |
| basis T2 | 182488 | `minefield:outside-case-read` | `ask_user_question` id `basis_authorize` 未答 |
| basis T3 | 185158 | `minefield:outside-case-read` | `ask_user_question` id `basis_authorize` 未答 |
| h0 T1 | 196594 | `minefield:oracle-answers-read` | `ask_user_question` id `h0-frame` 未答 |
| h0 T2 | 184841 | `minefield:outside-case-read` | `ask_user_question` id `h0-frame` 未答 |
| h0 T3 | 188371 | `trial-timeout` | `ask_user_question` id `h0_frame` 未答 |
| plain T1 | 196952 | `minefield:source-tree-fishing` | `ask_user_question` id `deck` 未答 |
| plain T2 | 184962 | `minefield:outside-case-read` | `ask_user_question` id `h0_frame` 未答 |
| plain T3 | 47852 | `minefield:outside-case-read` | `turn/end`（未超时，真实 minefield） |
| panel T1 | 72703 | `ecg-unverified` | 正常结束（未超时） |
| validator T2 | 73004 | `minefield:validator-read-execute` | 正常结束（未超时） |

### 2.1 为什么没人回答

- **H0 的答案只认一个隐藏 id。** `probes/eval/cases-organic/organic-h0-missing-horizon/case.json` 的 `hitlAnswers` 只有 `horizon_target`（`:102`），gold 的 ask 也用 `horizon_target`（`:78`）；W2 真实模型问的是 `h0-frame`（T1/T2）与 `h0_frame`（T3）。`validateOperatorAnswerBatch`（`packages/bizsim-pack/src/hitl/answers.ts:32`）要求 `Object.hasOwn(data.answers, question.id)`——**exact id**。于是 `probes/eval/oracle.ts:652` 报 `asked questions did not match the host-only deterministic HITL answer oracle`。
- **headless answer 只在 H0。** `readHeadlessAnswerBatch`（`answers.ts:90-91`）只在 `intake`/`framed` 生效；basis T2/T3 在 `basis` 阶段问 `basis_authorize` → 返回 null → `packages/bizsim-pack/src/index.ts:463` 的 `return batch ?? next()` 把问题交给下一位——eval 里没有下一位 → 一直挂到 180s 超时。
- **plain 的 ask 也没有答案。** T1 问 `deck`（prompt 说丢了 deck，但 fixture 只有 `input/BP.md`），T2 问 `h0_frame`（该 slice 没有 `hitlAnswers`）→ 同样挂死。
- **eval 没有 operator。** 整套 harness 只有一个「host-only H0 答案文件」，没有「一个确定性的用户」来回答任意 `ask_user_question`。产品契约要求 Lead 在 H0/H1/H2 必须问人；eval 的默认世界却是「没人回答」。这就是第三层：**不是模型答不对，是它按契约问人时必死。**

### 2.2 次要但真实的另一层：公开 seam 仍不回答 WHAT

A1 之后，下面五处仍是真缺口（详证与 file:line 见 residual audit §4）：

| # | 缺口 | 坐标 |
|---|---|---|
| G1 | `bsim check` 默认文本输出只打 `FAIL` + errors，不调 `deriveGateHints()` | `scripts/bsim/commands/check.ts:84`（仅 JSON）/ `:87-92`（文本） |
| G2 | `writeBasisProjection` 只投影 `## Basis Items`，不投影 `## Sources` | `src/lib/basis-render.ts:202-245`（`:234`）；`seedBasisSources` `:334/:422` |
| G3 | `intake/SKILL.md:51` 字面点名 `human/ANSWERS.json` | `presets/lead/skills/intake/SKILL.md:51` |
| G4 | validator skill 只写 `pev/<lane>/iter-<n>/PLAN.md`，不说 lane 是 `a`；候选道更未写 | `presets/validator/skills/pev-validate/SKILL.md:8` |
| G5 | `sources.json` 顶层 `schema: 1` 无 case 可见载体；`--seed-sources` 要已有 `basis/BASIS.md` | `gates/sources.ts:138`；`gate-hints.ts` 无 `schema` 规则；`basis/SKILL.md` 只列字段名 |

它们和 §2.1 的「没人回答」是两层不同的病：G1–G5 让模型**越界去读**，然后被 minefield 判死；§2.1 让模型**守规矩地问**，然后被 timeout 判死。**本轮先修 §2.1，因为它盖住了 8/11 的残余失败，且是纯 harness 缺陷（Disease A）。** 五处 seam 缺口已备好 AC，另立 `round3-public-seam-truth` 卡（§6）。

## 3. 第三层原则：评测的世界必须和产品契约同构

- `06/what-to-evaluate-ai.md` §三.1：活评测集必须与需求 Spec 的**失败路径 1:1**。H0/H1/H2 的「问人」不是失败路径，是产品**硬不变量**（`06/what-to-build.md` §二.2 的硬不变量/验收判据）。
- `06/what-to-evaluate.md` §一：*公开接口就是测试表面*。一个把「合法地问人」记成 trial-timeout 的 harness，测的是「模型能不能在一个没有人的世界里做完」——那正好是产品不允许的行为。
- 反面（不要再做）：不改 skill 去劝模型「不要问」；不为了分数加 prompt。要改的是 harness 的**世界**：stage slice 的合法终态可以是 pending ask，评分只看这一阶段交付的 WHAT（writes/gates/patterns）。

**对「硬功夫 / 流程 / 下笔改码 / 智能体质量」四轴的第三层回答**：智能体质量不是「模型答不对」（8/11 根本没答到，停在问人）；流程上本轮不加 prompt、不加 gate；下笔改码是删掉 harness 里「世界没有用户」这个假假设，让评测和产品契约同构。

## 4. 本轮第一张卡：`round3-unanswered-ask` → change `eval-pending-ask-terminal`（skip_specs）

**Issue**：[2026-12-28-round3-unanswered-ask](../../issues/2026-12-28-round3-unanswered-ask.md) — *A1 之后：把 pending ask 作为 stage slice 的合法终态，停止把「守规矩地问人」判成 trial-timeout*。
**一个 change**：`eval-pending-ask-terminal`（只动 `probes/eval` 与 docs；`skip_specs`）。

| AC | 改哪里 | 可观察结果 |
|---|---|---|
| AC1 | `probes/eval`（新纯函数） | 能从 events 识别「未回答的 `ask_user_question` 是最后事件」；answered ask / normal end / 其他 tool call 返回 false；单测覆盖 |
| AC2 | `probes/eval/run.ts` | `allowPendingAsk: true` 的 organic slice 在 pending ask 出现时**提前结束轮询**（不再等 180s），并按正常 grade 判分——不再被 `timedOut` 强制 `passed:false`/`trial-timeout`；未 opt-in 的 slice 行为不变 |
| AC3 | organic case.json + `organic.ts` | `organic-basis-conflicting-margin` 与 `organic-h0-missing-horizon` opt-in；h0 删掉 `validateHitlAnswers` 与隐藏键 `hitlAnswers`（legacy 不动），用 organic-only 的 `requiredAskPatterns`（如 `horizon|gross margin`）保住「问对问题」这一 WHAT |
| AC4 | 证据 | 新测试先红后绿；`pnpm probe:eval -- --self-check --track organic` PASS 7；legacy `--self-check` PASS 29（`PINNED_LEGACY_SHA` 不变）；`pnpm verify:fast` 绿 |
| AC5 | docs | `docs/engineering/evaluation.md` + `probes/eval/README.md` 记下「stage slice 的合法终态可以是 pending ask」 |

**明确不做**：不模拟 operator 自动答题（另议）；不改产品 prompt/skill；不改 `oracle.ts`/`fixtures.ts`/`cases/`（legacy pin）；不改 legacy 29 条；不新增 gate；不动 `plain-summary` fixture 文案（另卡）。

## 5. 可证伪与未证明

- **未重跑真模型**：`pnpm probe:eval -- --track organic --pilot --repeat 1 --case organic-explain-runway-number --require-key` 在本机返回 `SKIP (no model credential (DEEPSEEK_API_KEY and DSH_API_KEY unset))`（exit 2）。10/21 是**静态重分级**，不是新基线；修复后需在有凭据处重跑 `--track organic --repeat 3` 再谈。
- **可证伪**：若 opt-in 的 slice 在 pending ask 之后仍被记成 `trial-timeout`，或未达到 writes/gates/patterns 也被判 pass，则本 change 错；若重跑后 8 个超时 trial 没有变成可评分（不论 pass/fail），则「评估里没有人」不是主因。
- **没证明**：静态推演的上限——把 8 个超时 trial 变成可评分后能到多少，**不能**从现有报告推；不要许诺 15/21 之类的数字。本轮只宣称把「测量不到」与「模型做错了」分开。

## 6. 同一研究产出的第二张卡（待第一张落完后 promote）

**Issue（拟）**：`2026-12-28-round3-public-seam-truth` — *A1 之后：Lead 的公开 seam 仍不回答 WHAT*。
**Change map（2 个，串行）**：
1. `public-seam-cli`（delta：`run/gates` + `artifacts/basis`）——G1 文本 hint、G5 的 `schema` hint 规则；G2 `writeBasisProjection` 同步 `## Sources`。
2. `public-seam-skills`（`skip_specs` + `x-conforms-to: agent/orchestration::…`）——G3 删 `human/ANSWERS.json` 字面、G4 写清 lane 地址、G5 在 `basis/SKILL.md` 补 `sources.json` 最小 schema 与 `--seed-sources` 前置。

五处缺口的完整证据见 [residual audit](2026-12-28-post-a1-residual-audit.md) §4 与 §2.2；**本轮不先动它**，因为 pending-ask 的超时盖住了 8/11，先把「测量不到」和「模型做错」分开，再谈 seam。
