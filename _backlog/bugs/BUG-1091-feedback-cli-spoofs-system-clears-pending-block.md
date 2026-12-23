---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1091: bsim feedback --source system spoofs block_disposition and erases open human block request

## 症状

Any caller invoking `bsim feedback --source system --text "block_disposition resume"` silently erases an open human block request without any accepted/confirmed human decision in `decisions/DECISIONS.md`.

## 根因

`packages/bizsim-pack/src/lib/ledger.ts` (`pendingBlockRequest`) clears the block whenever `source === "system" && /^block_disposition\b/.test(textVal)` without checking `disposition === "accepted"` or matching a confirmed `block_disposition` row in `decisions/DECISIONS.md`; and `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`feedback`) accepts `--source system` directly from the public CLI. Boundary: legitimate internal system resolution backed by a confirmed `decisions/DECISIONS.md` row stays supported.

## 复现

- `appendFeedback(runDir, { source: "human", text: "please approve stop", disposition: "pending", route: "human_decision" })` → `pendingBlockRequest`: `"please approve stop"`
- `appendFeedback(runDir, { source: "system", text: "block_disposition resume", disposition: "pending", route: "human_decision", evidence: "" })` → `pendingBlockRequest`: `null`.

## 本该红的检查

`pendingBlockRequest` 测试未验证伪造 `--source system` 或未确认 `block_disposition` 不得解除阻塞。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/run/feedback-authority.spec.ts（待修时落测） :: `refuses spoofed system feedback clearing pending block request`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/ledger.ts` (`pendingBlockRequest`, `appendFeedback`)
- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`feedback`)
- 来源：Round 7 Hunter #3（RE-31 隐式权限逻辑审计）。
