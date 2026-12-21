---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
---

# BUG-877: bsim session --takeover after a rerun drops the present-evidence watermark and a pre-rerun presentation publishes the new FINAL

## 症状

reviewed 阶段 `bsim rerun` 后，logs/present.invalidated.json 记录 `{session_id:"session-a", max_seq:50}`；同一 session-a 的旧呈现被正确拒绝（`present evidence predates the latest rerun`）。随后 `bsim session <run> --id session-b --takeover` 把 state.session_id 改为 session-b（其日志里只有 rerun 之前的 seq 10 的 FINAL 呈现）——`publishRun` 直接接受，返回 `accepted_working_view`，FINAL 从未在 rerun 后呈现。

```text
control (same session, watermark applies) = refused: cannot publish: present evidence predates the latest rerun
after takeover to session-b (log has presented seq 10) = PUBLISHED status=accepted_working_view
marker after relink = {"session_id":"session-a","max_seq":50}
```

## 根因

`publishRun` 只在 `invalidation.sessionId === state.session_id` 时应用 watermark（`watermarkApplies`）。`bsim session --id session-b --takeover` 可在任意 phase 改 session_id，却既不使 marker 失效也不重绑；`watermarkApplies=false` 被当作「无 watermark」而非 fail-closed。于是任何 session-b 日志中的旧 presented 事件都被当作当前呈现。契约（run/evidence 与 Round 1 BUG-839）要求 rerun 后的新迭代必须重新 present。

## 复现

`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-relink-watermark.ts`

## 本该红的检查

state-sequence invariant 只走同 session 的 rerun→present→publish；Round 1 relink 测试只写 fresh present；没有「takeover 到只有 rerun 前呈现的 session」的序列。

## 修复编组

- 编组: solo
- 不并组: BUG-839: 旧 rerun 回执/水位已修；此卡是换 session 后水位失效

## 修好判据

- 永久回归: `tests/lib/run/state-sequence-invariants.spec.ts` :: `a takeover after rerun cannot reuse a pre-rerun presentation`
- 必须保持：同一 session 的 fresh present → publish 仍通过。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/publish.ts`（`watermarkApplies` / `publishRun`）
- `packages/bizsim-pack/src/host/workspace.ts`（`enterSession` / takeover 的 session_id 变更）
- `packages/bizsim-pack/src/lib/present-receipt.ts`
- 契约：`openspec/specs/run/evidence/spec.md`
