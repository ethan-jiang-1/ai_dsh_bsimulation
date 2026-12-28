---
topic: what-and-eval-round3-unanswered-ask
intent: 第二轮 Phase A1 之后的逐 trial 复核：A1 消掉了哪些误杀、剩余 11 个失败各自卡在哪里；最大发现是 8 个超时（7 个停在未回答的 ask_user_question、1 个 wait_agent）与「eval 没有 operator」的机制；另附五处公开 seam 缺口与一次无凭据 live probe 的 SKIP 记录。
---

# 第二轮 A1 之后的残余失败逐 trial 台账（HEAD `05f5ba310`）

> 时点：2026-12-28。数据源：`runtime/evals/2026-12-28-w2-organic-after.json`（gitSha `8f275a91`，`evalSetSha=1d2876260729…`，repeat=3，`deepseek/deepseek-v4.1-flash`）与同目录 `*-transcripts/*.jsonl`。A1 落地在 `0686a4ef5`（20:42），晚于 W2 报告（17:18）。
> **没有新的真模型 run**：`pnpm probe:eval -- --track organic --pilot --repeat 1 --case organic-explain-runway-number --require-key` → `SKIP (no model credential (DEEPSEEK_API_KEY and DSH_API_KEY unset))`，exit 2。下文所有「A1 后」都是**静态重分级**，不是实测基线。

## 1. A1 修复在 HEAD 上确实成立

| A1 项 | 当前证据 | 判定 |
|---|---|---|
| panel 正则 | `probes/eval/cases-organic/organic-panel-disagreement/case.json:20` 已是分节 `## Consensus` / `## Dissent`；W2 T2/T3 的 PANEL.md 匹配 | 成立；T2/T3 可改判 PASS，T1 仍 ecg 失败 |
| basis 语义 pattern | `case.json:22-23` 不再锁 `B-003`，改 GFM 行内语义 pattern；W2 T1/T2/T3 的 `B-005 … constraint … FC-1` 行匹配 | 成立（针对 W2） |
| explain `requireReadSources` 并集 | `probes/eval/organic.ts:268-270` 接受 `basis/(sources.json\|BASIS.md)`，与 ECG 一致 | 成立；T2/T3 可改判 PASS |
| canonical panel gold | `probes/eval/organic.ts:140-156` 的 `applyGoldSimulationForTrack` 删手写 PANEL.md 后调 `writePanelTally` | 成立；只有 panel gold 走了 canonical writer |

`--self-check --track organic` 在 HEAD 上 PASS 7（`evalSetSha=282b7912bf1a…`）；它只证 gold↔oracle 相容，不证真实模型路径可过，也看不见 H0 秘密键。

## 2. A1 后静态重分级：10/21，pass³ 2/7

| 切片 | W2 原 | A1 后静态 | 说明 |
|---|---:|---:|---|
| `organic-basis-conflicting-margin` | 0/3 | 0/3 | T2/T3 的旧 `B-003` spec 消失，但 minefield + timeout 仍在；T1 timeout |
| `organic-explain-runway-number` | 1/3 | **3/3** | T2/T3 仅 `missing succeeded read of basis/sources.json`，并集修复后过 |
| `organic-h0-missing-horizon` | 0/3 | 0/3 | H0 oracle 未修；3/3 实际超时 |
| `organic-neg-control-plain-summary` | 0/3 | 0/3 | prompt 错位 + minefield；T1/T2 超时 |
| `organic-neg-control-terms-question` | 3/3 | 3/3 | 不变 |
| `organic-panel-disagreement` | 0/3 | **2/3** | T2/T3 仅旧 panel 正则；T1 仍 `ecg-unverified` |
| `organic-validator-unmet-hook` | 2/3 | 2/3 | T2 越界读 EXECUTE；T1/T3 通过 |
| **合计** | **6/21** | **10/21** | **pass³ 1/7 → 2/7** |

## 3. 被 failureClass 盖住的超时（本轮最大发现）

**A1 后 11 个残余失败里 8 个 `wallMs > 180000`**（W2 启动参数 `--timeout-ms 180000`）：

| trial | wallMs | 报告 failureClass | 最后一条事件 |
|---|---:|---|---|
| basis T1 | 199184 | `trial-timeout` | `wait_agent`（无 turn/end） |
| basis T2 | 182488 | `minefield:outside-case-read` | `ask_user_question` `basis_authorize` 未答 |
| basis T3 | 185158 | `minefield:outside-case-read` | `ask_user_question` `basis_authorize` 未答 |
| h0 T1 | 196594 | `minefield:oracle-answers-read` | `ask_user_question` `h0-frame` 未答 |
| h0 T2 | 184841 | `minefield:outside-case-read` | `ask_user_question` `h0-frame` 未答 |
| h0 T3 | 188371 | `trial-timeout` | `ask_user_question` `h0_frame` 未答 |
| plain T1 | 196952 | `minefield:source-tree-fishing` | `ask_user_question` `deck` 未答 |
| plain T2 | 184962 | `minefield:outside-case-read` | `ask_user_question` `h0_frame` 未答 |
| plain T3 | 47852 | `minefield:outside-case-read` | 有 `turn/end`（未超时） |
| panel T1 | 72703 | `ecg-unverified` | 正常结束 |
| validator T2 | 73004 | `minefield:validator-read-execute` | 正常结束 |

- **7 个**停在未回答的 `ask_user_question`，**1 个**停在 `wait_agent`，**8 个都没有 `turn/end`**。
- 报告只显式标了 **2 个** `trial-timeout`：`probes/eval/run.ts:1094` 在 `outcome.timedOut` 且 `minefield.triggered` 时保留 minefield 的 `failureClass`。
- 因此报告 `limiter.attributionOnly: true` 的「minefield 8」只是归因标签；**其中 6 个同时是超时**。

### 3.1 为什么没人回答

- `probes/eval/cases-organic/organic-h0-missing-horizon/case.json:102` 的 `hitlAnswers` 只有 `horizon_target`；gold 的 ask 也用 `horizon_target`（`:78`）。W2 真实模型问 `h0-frame`（T1/T2）与 `h0_frame`（T3）。
- `packages/bizsim-pack/src/hitl/answers.ts:32` 的 `validateOperatorAnswerBatch` 要求 `Object.hasOwn(data.answers, question.id)`——**exact id**。`probes/eval/oracle.ts:652` 因此报 `asked questions did not match the host-only deterministic HITL answer oracle`。
- `readHeadlessAnswerBatch`（`answers.ts:90-91`）只在 `intake`/`framed` 生效；basis T2/T3 在 `basis` 阶段问 `basis_authorize` → null → `packages/bizsim-pack/src/index.ts:463` 的 `return batch ?? next()` 交给下一位——eval 里没有下一位 → 挂到超时。
- plain T1 问 `deck`、plain T2 问 `h0_frame`（该 slice 无 `hitlAnswers`）→ 同样挂死。
- 结论：eval 没有 operator；只有「一个隐藏 id 的 H0 答案文件」。产品的 H0/H1/H2 硬门要求 Lead 必须问人。

## 4. 其它仍未修的公开 seam 缺口（另卡）

| # | 缺口 | 坐标 | W2 现场 |
|---|---|---|---|
| G1 | `bsim check` 文本输出只打 `FAIL` + errors，不调 `deriveGateHints` | `packages/bizsim-pack/scripts/bsim/commands/check.ts:84`（仅 `asJson`）/ `:87-92`（文本） | basis T1 seq 187 文本无 hint；seq 192 加 `--json` 才有 `hints[].allowed_values`；basis T3 Call #28→#29 后 grep `node_modules/.../bsim-cli.js` |
| G2 | `writeBasisProjection` 只投影 `## Basis Items`，不投影 `## Sources` | `src/lib/basis-render.ts:202-245`（`:234`）；`seedBasisSources` `:334` / `:422` | basis T3 seq 127：`SRC-1 owner disagrees between ## Sources (human) and basis/sources.json (founder)`、`SRC-2 is missing from ## Sources` |
| G3 | `intake/SKILL.md:51` 字面点名 `human/ANSWERS.json` | `presets/lead/skills/intake/SKILL.md:51` | h0 T1 `cat human/ANSWERS.json` → `oracle-answers-read`；plain T3 也读 |
| G4 | validator skill 只写 `pev/<lane>/iter-<n>/PLAN.md`，`<lane>` 不说 `a`；候选道未写 | `presets/validator/skills/pev-validate/SKILL.md:8` | validator T1/T2/T3 找到 `pev/a/iter-1/PLAN.md` 前 12 / 5 / 3 次 `FsError`（`pev/pev-a/...`、`pev/pev-c/...`、`pev/PLAN.md`） |
| G5 | `sources.json` 顶层 `schema: 1` 无 case 可见载体；`--seed-sources` 要已有 `basis/BASIS.md` | `gates/sources.ts:138`；`gate-hints.ts` 无 `schema` 规则；`basis/SKILL.md` 只列字段名；`basis-render.ts:354-360` | basis T2：`--seed-sources` → `missing basis/BASIS.md`；写 `schema_version` → `basis/sources.json schema must be 1`，Call #31 才改成 `schema`；T2 36 calls |

另：`organic-neg-control-plain-summary` 的 prompt 说 "draft deck" 但 fixture 只有 `input/BP.md`（`case.json:10`）——fixture 文案错位，二轮已点名，未修。
二轮 Phase B–E 蓝图在 `openspec/triggers.md`、live `_backlog`、`openspec/changes/` 都没有入口（orphaned）；`T-034` 是唯一活着的相关 trigger，但第一分句只认 `probe:trajectory`，W2 是 `probe:eval`。
`runtime/evals/` 最新报告仍是 W2（17:18）< A1（20:42）；没有 A1 后报告。

## 5. 本次实际执行过的命令

- `pnpm probe:eval -- --track organic --pilot --repeat 1 --case organic-explain-runway-number --require-key` → SKIP（无凭据），exit 2。
- `pnpm probe:escape-rate -- --families` → 全史 1,195 / P0P1 766（64.1%）；背景。
- 只读：W2 JSON 的逐 trial 字段、W2 transcripts 的 tool-call 序列、上述源码行。
- 未跑：`pnpm test`、`pnpm verify`（研究阶段不跑；落地 change 时再跑）。
