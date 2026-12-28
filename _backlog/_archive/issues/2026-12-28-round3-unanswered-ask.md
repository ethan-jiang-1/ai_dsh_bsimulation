---
status: 已结
opened: 2026-12-28
type: Task
review: agent
reviewed: 2026-12-29
reviewer: subagent:review-pending-ask
review_note: AC1: probes/eval/organic.ts endsOnPendingAsk + tests/checks/eval/eval-organic-and-explain.test.ts | AC2: probes/eval/run.ts pollSettledTurn + report pendingAsk field | AC3: organic-basis-conflicting-margin + organic-h0-missing-horizon case.json allowPendingAsk, hitlAnswers removed | AC4: pnpm probe:eval -- --self-check --track organic PASS 7 (7ecc1d0be484); legacy PASS 29 (84ffbc3ae624); pnpm verify:fast 30 PASS; pnpm test:checks 1092 PASS; pnpm test:docs 159 PASS | AC5: docs/engineering/evaluation.md; probes/eval/README.md
---

# Issue: Round 3：pending ask 是 stage slice 的合法终态，不是 trial-timeout

> 来源研究：[2026-12-28-what-and-eval-round3-unanswered-ask](../research/2026-12-28-what-and-eval-round3-unanswered-ask/README.md)（主文档 §0–§4、residual audit §2–§3）。

## 问题与期望结果

A1 之后 W2 的 11 个残余失败里 **8 个 `wallMs > 180s`**：**7 个停在未回答的 `ask_user_question`**（`h0-frame` / `basis_authorize` / `deck`），1 个停在 `wait_agent`；全部没有 `turn/end`。报告只标了 2 个 `trial-timeout`，因为 `probes/eval/run.ts:1094` 在 `timedOut` 且 `minefield.triggered` 时保留 minefield 的 `failureClass`，把超时块盖住了（`limiter.attributionOnly: true`）。

产品把 H0/H1/H2 定为硬门，skill 要求 Lead 在这些点必须问人。eval 却只为隐藏 id `horizon_target` 备了 H0 答案（`validateOperatorAnswerBatch` 精确 id），且 `readHeadlessAnswerBatch` 只在 `intake|framed` 生效；`basis` 阶段的 `basis_authorize`、没有 `hitlAnswers` 的 slice 的 ask 一律没人回答 → 180s → `passed:false`。**Lead 越守规矩，越必死。**

期望结果：**stage slice 的合法终态可以是 pending ask**。slice 声明 `allowPendingAsk: true` 时，出现未回答的 `ask_user_question` 就提前结束轮询，并按正常 oracle 判分（writes/gates/patterns 仍全部要过）；未 opt-in 的 slice 行为不变。`organic-h0-missing-horizon` 去掉隐藏键 `hitlAnswers`/`validateHitlAnswers`，不新增措辞 oracle。

## 当前情况

- 静态重分级（不是新真模型 run）：W2 `6/21 → 10/21`、`pass³ 1/7 → 2/7`；残余 11 个：报告主因 minefield 8、trial-timeout 2、ecg-unverified 1。逐 trial 复核后，8/11 实际超时（7 unanswered ask + 1 `wait_agent`）。
- 未答 ask 的具体 id：basis T2/T3 `basis_authorize`；h0 T1/T2 `h0-frame`、h0 T3 `h0_frame`；plain T1 `deck`、plain T2 `h0_frame`。
- `probes/eval/cases-organic/organic-h0-missing-horizon/case.json:102` 的 `hitlAnswers` 只有 `horizon_target`，gold 的 ask 也用它（`:78`）；W2 真实模型从未问过这个 id。
- `packages/bizsim-pack/src/hitl/answers.ts:32` 要求 `Object.hasOwn(data.answers, question.id)`；`:90-91` 只让 headless answer 在 `intake|framed` 生效；`packages/bizsim-pack/src/index.ts:463` 的 `return batch ?? next()` 在 eval 里没有下一位。
- 一份无凭据 probe：`pnpm probe:eval -- --track organic --pilot --repeat 1 --case organic-explain-runway-number --require-key` → `SKIP (no model credential (DEEPSEEK_API_KEY and DSH_API_KEY unset))`（exit 2）。**未重跑真模型，10/21 是静态重分级，不是新基线。**
- 另五处公开 seam 缺口（check 文本无 hint、`## Sources` 投影漂移、`intake` 点名 `ANSWERS.json`、validator lane 路径、`sources.json` 的 `schema` 无载体）见研究 §2.2；**不在本卡**，另立 `round3-public-seam-truth`。

## 未决问题

- 无。pending-ask 终态不引入 operator 自动答题——`R-023` 明确 H1/H2 归人、反对自动 `ANSWERS.json`；本卡不改产品行为，只让 eval 不再把「按契约问人」记成超时。

## 下一步

1. `pnpm backlog:move 2026-12-28-round3-unanswered-ask --status 待落地 --change eval-pending-ask-terminal`，开单一 `skip_specs` change `eval-pending-ask-terminal`（只动 `probes/eval` 与 docs）。
2. 按 AC1–AC5 改 `probes/eval/{run.ts,organic.ts}` 与两个 organic case.json，补测试；跑 `--self-check --track organic`、legacy `--self-check` 与 `pnpm verify:fast`。
3. 归档时同步归档研究题（本卡为研究唯一活跃消费者；第二张 `round3-public-seam-truth` 卡如已立则保留研究活跃，否则随本卡 closeout 归档）。

## 方案与取舍

- 已排查 `openspec/rejected/`：`R-023`（H1/H2 归人、禁止自动 ANSWERS.json / 无约束 LLM 冒充人）——本卡**不**加 operator 模拟器，只承认「问完人停下」是合法终态，正是遵守 R-023；`R-054`（`n=1` 不算 ship gate、不建平行 harness）——仍用 DSH 原生 `probe:eval`，不新建 harness；`R-062`（无 ablation 不砍 prompt）——本卡不改任何产品 prompt/skill；`R-016`（不给 `ask_user_question` 传无界 timeout）——无关。
- 取舍 A：**不模拟 operator**。给 H1/H2 自动答「推荐选项」会违反 R-023 的精神，且会把「答得对不对」变成第二个隐藏 oracle；本轮只把 pending ask 作为终态，评分只看 stage 的 WHAT。
- 取舍 B：**不做成「任何 timeout 都算 pass」**。只有 opt-in 的 slice、且最后事件是未回答的 `ask_user_question` 才提前结束并按正常 grade 判分；writes/gates/patterns 任何一项不过仍 fail。未 opt-in 的 slice 行为完全不变。
- 取舍 C：h0 删隐藏键后，**不**用 `requiredAskPatterns` 这类措辞正则替代（review 实测 W2 三个真实 h0 ask 的 question/header 都不提 horizon，锁措辞就是把 gold 当契约）；h0 仍由 `expectAskUser: true` + `maxAskCards: 1` 要求一张问卡；legacy 29 条与 `PINNED_LEGACY_SHA` 不动。

## OpenSpec 落点

- capability: none: 只改 `probes/eval` 评测 harness 与 docs，不改产品行为（`skip_specs: true`）
- 入口: `pnpm probe:eval -- --track organic` 及 `pnpm probe:eval -- --self-check --track organic`
- 看到: opt-in 的 slice 在未回答的 `ask_user_question` 处提前结束（不再等 180s），按正常 grade 判分；h0 不再依赖隐藏 id `horizon_target`；未 opt-in 的 slice 与 legacy 29 条不变
- 反例: 去掉 pending-ask 检测或 `allowPendingAsk` → 对应单测红；把 artifacts 未达标的 pending-ask trial 判 pass → 新增测试红；`PINNED_LEGACY_SHA` 或 legacy self-check 变化 → 红
- 证据面: `tests/checks/eval/eval-organic-and-explain.test.ts`（pending-ask 纯函数 + opt-in 判分）、`pnpm probe:eval -- --self-check --track organic`、legacy `--self-check`、`pnpm verify:fast`
- 明确不做: 不模拟 operator 自动答题；不改产品 prompt/skill；不改 `probes/eval/oracle.ts`/`fixtures.ts`/`cases/`（legacy pin）；不改 legacy 29 条；不新增 gate；不动 `plain-summary` fixture 文案（另卡）

## 验收标准

- [ ] AC1: `probes/eval` 有纯函数能从 events 识别「未回答的 `ask_user_question` 是最后事件」；answered ask / normal end / 其他 tool call 返回 false；单测覆盖。
- [ ] AC2: `allowPendingAsk: true` 的 organic slice 在 pending ask 出现时提前结束轮询（不等 180s），按正常 grade 判分，不再被 `timedOut` 强制 `passed:false`/`trial-timeout`；未 opt-in 的 slice 行为不变。
- [ ] AC3: `organic-basis-conflicting-margin` 与 `organic-h0-missing-horizon` opt-in；h0 删 `validateHitlAnswers` + `hitlAnswers`（隐藏键），不新增措辞 oracle。
- [ ] AC4: 新测试先红后绿；`pnpm probe:eval -- --self-check --track organic` PASS 7；legacy `--self-check` PASS 29（`PINNED_LEGACY_SHA` 不变）；`pnpm verify:fast` 绿。
- [ ] AC5: `docs/engineering/evaluation.md` + `probes/eval/README.md` 记下「stage slice 的合法终态可以是 pending ask」。

## Change map

- change_count: 1
- changes: eval-pending-ask-terminal
- why_this_many: 一条纯 harness 的终态语义（pending ask = 合法终态）+ 两个 organic slice 的 opt-in + 测试/文档，同属一个契约
- not_split_because: 拆开会让 slice 仍被 timeout 判死，或只有终态检测而没有 slice 使用它
- landing_order: 本轮第一张；`round3-public-seam-truth` 随后

## 落地关联

- change: `eval-pending-ask-terminal` (archived 2026-12-29)
