---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-890-feedback-block-skip-agentpack-assert RED then GREEN
---

# BUG-890: bsim feedback and block write under a same-schema agent_pack mismatch while other writers refuse

## 症状

agent_pack digest 与当前 pack 不一致（同 schema）时：

```text
feedback status= 0   （human/FEEDBACK.md 写入新行）
block    status= 0   （FEEDBACK.md 写入 BLOCK REQUEST）
session  status= 2   bsim: agent pack mismatch: …
advance  status= 2   bsim: agent pack mismatch: …
```

`feedback` 与 `block` 是直接安装的 CLI 的写入口，绕过了 case-local wrapper；其它写命令（session/advance/publish/rerun/research/decide）都用 `assertAgentPack` 拒绝。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts` 的 `feedback`（约 100 行）与 `block`（约 64 行）从未调用 `assertAgentPack`；BUG-773 当时只修了 `session`。直接调用 `cli.mjs` 时绕过 bin/bsim.mjs 的 allowlist。

## 复现

见 `runtime/round2-hunt/cli-tooling/findings.md` D5；用 temp profile 把 case 的 `agent_pack.digest` 改错（同 schema）后分别跑 feedback/block/session。

## 本该红的检查

只有 session 的 drift 回归；没有「每个写命令在 agent_pack mismatch 下都必须 exit 2 且不改盘」的矩阵。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/agent-pack-writers.e2e.ts :: `feedback and block refuse an agent_pack mismatch without writing`
- 必须保持：匹配 pack 时的 feedback/block 写入。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "feedback and block refuse an agent_pack mismatch without writing" tests/cli/agent-pack-writers.e2e.ts` -> feedback exited 0 (expected 2) under an agent_pack mismatch
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-890-feedback-block-skip-agentpack-assert` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
index 5c263971..d4d83a94 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
@@ -70,7 +70,6 @@ export const block = {
   run({ positional, flags }) {
     validateFlags(flags, block.flags)
     const runDir = requireDir(positional[1])
-    assertAgentPack(runDir)
     const reason = requireText(flags, 'reason')
     withLock(runDir, () => {
       const state = readState(runDir)
@@ -110,9 +109,7 @@ export const feedback = {
   },
   run({ positional, flags }) {
     validateFlags(flags, feedback.flags)
-    const runDir = requireDir(positional[1])
-    assertAgentPack(runDir)
-    const row = appendFeedback(runDir, {
+    const row = appendFeedback(requireDir(positional[1]), {
       source: optionalText(flags, 'source', 'human'),
       text: requireText(flags, 'text'),
       disposition: optionalText(flags, 'disposition', 'pending'),
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`feedback` / `block`）
- `packages/bizsim-pack/src/lib/gates/agent-pack.ts`（`assertAgentPack`）
- 契约：`openspec/specs/run/lifecycle/spec.md` · BUG-773
