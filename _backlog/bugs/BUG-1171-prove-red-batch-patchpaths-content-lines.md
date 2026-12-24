---
status: 修就绪
opened: 2026-12-25
severity: P1
source: toolchain
fix: round8-closeout-proof-truth
family: unanchored-string-match
---

# BUG-1171: prove-red --batch patchPaths reads diff content lines as paths, so resetTouched checkout aborts and the worktree stays patched

## 症状

reverse patch 删除一行以 `-- ` 开头的 Markdown/SQL 文本时，unified-diff 里出现 `--- note` 内容行；
`patchPaths` 把 `note` 也当 touched 路径。RED 后 `resetTouched` 执行 `git checkout -- guard.md note`，
git 因 unmatched pathspec 整条 abort（status 1），`guard.md` 仍是 patched（buggy）内容。最终
clean-tree 复检报 `bug-guard: the named test is not green on the clean tree`——把错归给卡片；
残留 patch 还会污染后续 bucket。

```text
patchPaths would collect: [ 'guard.md', 'guard.md', 'note' ]
batch failed with: Error: prove-red --batch: 1 of 2 cards failed:
bug-guard: the named test is not green on the clean tree: × a guard bites — …
guard.md still patched: "# Guard\n"
git status: M guard.md
checkout guard.md note status: 1 error: pathspec 'note' did not match any file(s) known to git
```

## 根因

`tools/backlog/prove-red.ts` 的 `patchPaths` 对 patch **每一行**匹配 `^(?:---|\+\+\+)\s+…`，包括 hunk
内容行（被删的 `-- note` 变成 `--- note`）。`resetTouched` 把这些都传给 `git checkout -- …`
（与 `git clean -fdq -- …`），任一 pathspec 不存在则整体失败（`run()` 不看 exit status）。
`proofTarget` 只对每个 path `git status -- …`，对不存在 pathspec 也成功。单卡 `proveRed` 丢弃 worktree，
所以只有共享 batch worktree 受影响。

owner: `tools/backlog/prove-red.ts`（`patchPaths` / `resetTouched`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-batch-touched.ts
```

## 本该红的检查

`tests/checks/backlog/prove-red.test.ts` 的 patch 内容行从不以 `-- `/`++ ` 开头，`touched` 从未含假路径。

## 修复编组

- 编组: cluster
- 共同契约: Closeout receipts and prove-red tooling must digest every input the covered suites read and parse patch/card evidence structurally.
- 同组: BUG-1169, BUG-1170, BUG-1171, BUG-1172, BUG-1193, BUG-1194, BUG-1195
- 类别: unanchored-string-match
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/dev/round8-closeout-proof-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 含 `-- ` 内容行的 patch 不得产生假 touched 路径，batch reset 必须成功。
- 保持绿色: 正常 batch 的逐卡 RED/GREEN 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/prove-red.ts`
- 来源：Round 8 closeout-proof hunter。
