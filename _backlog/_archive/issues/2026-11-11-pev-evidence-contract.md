---
status: 已结
opened: 2026-11-11
type: Feature
review: agent
reviewed: 2026-11-11
reviewer: agent
review_note: PEV evidence contract landed; pev-contract tests 4 pass, pnpm test 1014 pass, verify:fast PASS; full verify/_dist regeneration follows the archive
---

# Issue: PEV 用可执行证据替代形状 gate

## 问题与期望结果

PEV-A/PEV-C 是产品“独立验证”承诺的载体。当前 `bsim check --gate pev`
只证明文件形状：实验 A1 用**空 hooks、空 hook results、空 DISPOSITION** 加
`validation_verdict: pass` 得到 `PASS pev`；A3 在第 4 次 iteration 写 pass 仍
`PASS`；A4 显示 `validated_by` 只是一个非空字符串，PEV-A 连这个都不要求。
这不是“validator 偶尔严不严”的问题，是 **PASS 的语义没有被 gate 证明**。

期望结果：PEV PASS 必须意味着：
1. PLAN 的每个 hook 都有可观察 check / required evidence / pass condition；
2. VALIDATE 逐 hook 给出 result + evidence，没有漏项；
3. verdict 与 hook results / findings 一致（零 CRITICAL 且全 hook pass 才是 pass）；
4. validator 是一个独立 child，child header `agentPreset: validator` 能与
   `validated_by`/DISPOSITION 对上；
5. attempts 上限由 gate 执行（initial + 2 retries = 3；第 4 次不能 pass）；
6. `fail` 仍然挡住 gate，但超界有唯一合法路径：`DISPOSITION` 写
   `human_review_required` → `bsim block` → human `block_disposition`；
7. 证据绑定当时的 `source_iteration` / `source_basis_digest` / `plan_digest`
   （现有行为保留）。

## 当前情况

- 证据：[实验记录](../research/2026-11-11-dsh-orchestration-native-fit/2026-11-11-experiment-record.md)
  A1–A5；[PEV 设计](../research/2026-11-11-dsh-orchestration-native-fit/2026-11-11-pev-orchestration-design.md)
  §2–§3。
- `checkPev`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）检查 lane 文件存在、
  `validation_verdict: pass`、digest 绑定、PEV-C 的 `validated_by` 非空、
  comparison-set 完整；**不解析** PLAN 的 `## Hooks`、VALIDATE 的
  `## Hook results`、`DISPOSITION.md` 内容、child session 身份、迭代数。
- `pev` gate 的 pass-only 是对的；问题是缺“覆盖 + 身份 + 上限 + 终态”的证据。
- G8（2026-10-22）记录过三个官方 fail 轮次、Lead 直接月表模拟反驳、官方
  verdict 仍 fail；当时的 gate 还接受 fail（已修）。这说明 PEV 的判定/升级/
  人类裁决没有闭环。

## 未决问题

- **attempts 数**：本卡按 3（initial + 2 retries，匹配 `run-protocol` 的
  candidate PEV-C 和 `candidate` skill）；PEV-A skill 现在写“max 2 rounds”，
  需要统一。若 owner 要 2 attempts，gate 改一个数即可，但仍必须执行。
- **无 session log 的可移植 run**：child header 证据不可用时，gate 应是
  WARN 还是 FAIL？本卡建议：可读则 FAIL，不可读则 WARN 并在 disposition
  标 `evidence_unavailable`，不伪造。
- **行为判断不可 gate**：gate 能证明覆盖/身份/上限/一致性，不能证明
  validator 判断正确；这一点必须写进 brief 的可靠性层（不作为本卡的 gate）。

## 下一步

1. owner 定性后：`pnpm openspec:new pev-evidence-contract --issue pev-evidence-contract`。
2. 先落确定性 fixtures（A1/A3 的反例必须先红），再落 skill/template。
3. 关闭前至少一次 controlled PEV-A observation（seeded defect → validator fail
   → repair → pass）或明确记录未收集。

## 方案与取舍

- **A（选定）gate + 模板 + child 证据**：PLAN hooks 结构化；VALIDATE 逐 hook
  result/evidence；DISPOSITION 处置 finding；gate 查覆盖、verdict 一致、attempts、
  child `agentPreset: validator`；fail 仍 FAIL，超界走 `bsim block`。
  代价：模板/skill/gate/spec 一起改；需要 child session 证据的可移植降级策略。
- **B（否）workflow 脚本驱动 PEV**：workflow 的 `agent()` 不能钉
  `agentPreset`，分支会继承 Lead 组合；validator 会变成 Lead 克隆。违反原意图。
- **C（否）保持现状，只加 prose**：A1 已经证明空 hooks/空 results 能过；
  prose 不改变 gate 的证据层。
- **D（否）让 fail 通过 gate / 用 `human_review_required` 当 pass**：会把
  “超界”伪装成“通过”；H2/FINAL 会失去阻塞。正确做法是 fail 红 + block 请求。

## 验收标准

- `bsim check --gate pev` 对以下输入必须 FAIL，并命名 lane/iter/原因：
  - PLAN 无 hook 行；PLAN 有 hook 但 VALIDATE 无对应 result；
  - VALIDATE result 缺 evidence；verdict pass 但有 CRITICAL 或 fail hook；
  - `validated_by` 为空，或 child header 不是 `agentPreset: validator`；
  - iter-1/2/3 都 fail 后 iter-4 pass（attempt cap）；
  - 旧 `source_basis_digest` / `plan_digest`（保留现有）。
- 干净 3-hook lane + validator child + 全 evidence → `PASS pev`。
- `fail` + `DISPOSITION human_review_required` → gate FAIL；`bsim block` 成功；
  human `block_disposition` 后 run 进入 block 路径，不进入 H1/H2/FINAL。
- `pnpm test` / `pnpm verify` 覆盖新 gate 的正反 fixture；`openspec:check` 绿。
- 一次 controlled PEV-A：seeded numeric defect → validator fail → repair →
  第二次 pass；child header/session id 记录在证据里（不是 gate 的替代）。

## Change map

- change_count: 1
- changes: pev-evidence-contract
- why_this_many: 一个合同（PEV 证据语义）+ 一个执行它的 gate；模板/skill/spec 是同一合同的载体，拆开会让 gate 与合同脱节。
- not_split_because: 只改 gate 会缺少 hook/disposition 的写作形状；只改模板会继续被空 hooks 穿透；两者必须一起验收。
- landing_order: pev-evidence-contract

## 落地关联

- change: `pev-evidence-contract` (archived 2026-11-11)
