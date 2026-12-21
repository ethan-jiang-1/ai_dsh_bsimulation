---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-874: failed takeover restores state.json and CURRENT.md but still appends the journal.md release line

## 症状

`enterSession({mode:'bind', takeover:true})` 在 `workingDirectory.set` 抛错时返回错误，`state.json` 与 `CURRENT.md` 字节恢复（stateRestored=true, currentRestored=true），但 `journal.md` 仍新增：

```text
## <ts> · lead

session released for takeover: session-old -> session-new
```

state 仍说 session-old 拥有该 run，证据 journal 却说已释放。违反 BUG-831 的「failed takeover leaves the case unchanged（原子）」承诺。

## 根因

`enterSession` 的 takeover 分支用 `releaseOwnerForTakeover` → `mutateStateWithAudit(..., appends:[journalAppend('lead','session released for takeover: …')])`。`workingDirectory.set` 失败后的回滚（`workspace.ts` 的 takeoverSnapshot 分支）只重写 `state.json` 与 `CURRENT.md`，不删 `journal.md` 的追加行（journal 是 structure 必需 artifact）。需要把 journal append 纳入同一快照回滚。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E2 段）
（独立脚本：`runtime/round2-hunt/cockpit-workspace/probe-takeover-journal.ts`）

## 本该红的检查

BUG-831 回归只比 `state.json` 的 owner/revision；没有对 `journal.md`（或整 run 字节快照）做失败后不变的断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/round2-takeover-journal.spec.ts :: `a failed takeover leaves journal.md unchanged`
- 必须保持：成功 takeover 的 journal 记录。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts`（`enterSession` takeover 回滚）
- `packages/bizsim-pack/src/host/workspace.ts` 的 `journalAppend` 路径
- 契约：`openspec/specs/run/lifecycle/spec.md` · BUG-831 归档 change
