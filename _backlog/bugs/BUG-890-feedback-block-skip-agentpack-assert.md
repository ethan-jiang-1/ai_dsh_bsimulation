---
status: 调查中
opened: 2026-12-21
severity: P2
source: contract
fix: none
family: none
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

- 编组: solo
- 不并组: BUG-773: 旧 session guard 缺口；此卡是 feedback/block 未接入

## 修好判据

- 永久回归: tests/cli/agent-pack-writers.e2e.ts :: `feedback and block refuse an agent_pack mismatch without writing`
- 必须保持：匹配 pack 时的 feedback/block 写入。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`feedback` / `block`）
- `packages/bizsim-pack/src/lib/gates/agent-pack.ts`（`assertAgentPack`）
- 契约：`openspec/specs/run/lifecycle/spec.md` · BUG-773
