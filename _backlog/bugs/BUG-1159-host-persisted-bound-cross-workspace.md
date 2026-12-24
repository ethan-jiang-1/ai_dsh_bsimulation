---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-shell-guard-truth
family: path-identity-noncanonical
---

# BUG-1159: resolveRunForSession's persisted-bound branch still trusts cross-workspace/symlinked cwd (BUG-1064 residual)

## 症状

dormant session 的 `header.cwd = wsA`，persisted `workspace-root/change` cwd 是 `wsB/runs/case-b`
（或 symlink `wsA/link-to-b`）时，`resolveSessionRun(ctx, id, {allowSingle:false})` 返回
`{run: <wsB case / symlink>, source:'binding'}`；live-agent 的 `workingDirectory` 分支对这两个值都拒绝
（round7 fix）。`cockpit/routes.ts` 的 `bindRoute` 与 `POST /bizsim/cases` 的 `currentRun` 消费该 resolver，
dormant session 因此能读 foreign case 的 projection。

```text
[F7-foreign] resolveSessionRun -> {"run":"…/ws-b/runs/case-b","source":"binding"}
[F7-symlink] resolveSessionRun -> {"run":"…/ws-a/link-to-b","source":"binding"}
direct resolveRunForSession bound -> {"run":"…/ws-b/runs/case-b","source":"binding"}
```

## 根因

`packages/bizsim-pack/src/host/workspace.ts`：`if (typeof bound === 'string' && bound !== '') return
isRunDir(bound) ? {run: bound, source:'binding'} : …` 只查 `isRunDir`，不查
`lstatOrNull(bound).isSymbolicLink()` 也不查 `runInsideWorkspace(resolved, header.cwd)`
（这两条是 BUG-1064 加在 `workingDirectory` 分支上的）。`bound` 来自
`findPersistedBinding(observed, header.cwd)`（`resolveSessionRun`），它返回任何非 workspace cwd。
边界：live agent 的 `workingDirectory` 路径、`enterSession`、`activeLeadCaseDirOf` 仍被约束。

owner: `packages/bizsim-pack/src/host/workspace.ts`（`resolveRunForSession` 的 bound 分支）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F7
```

## 本该红的检查

`tests/lib/host/round7-host-fences.spec.ts` 的 “rejects symlinked and cross-workspace workingDirectory
bindings” 只传 `workingDirectory.get()`；没有 observed-events 里 foreign/symlinked persisted cwd 的样本。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: path-identity-noncanonical
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— persisted bound 指向其他 workspace / symlink 时必须拒。
- 保持绿色: 同 workspace 的合法 binding 仍解析。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts`
- `packages/bizsim-pack/src/cockpit/routes.ts`
- 来源：Round 8 shell-egress hunter（BUG-1064 的 residual input channel）。
