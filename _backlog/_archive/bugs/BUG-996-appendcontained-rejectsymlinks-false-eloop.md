---
status: 不修
opened: 2026-12-23
severity: P1
source: contract
family: round6-write-containment
review: skipped
reviewed: 2026-12-22
review_note: intentional O_NOFOLLOW security invariant pinned by tests/lib/gates/artifact-gates.spec.ts:924
---

# BUG-996: `appendContained` throws `G18` even when `rejectSymlinks: false` on a valid in-case symlink

## 症状

违反 `appendContained` 的 `options.rejectSymlinks` 契约。当调用方显式传入 `{ rejectSymlinks: false }` 且目标 `link.md` 指向同一 case 内部的合法文件 `real.md` 时，`appendContained` 仍抛出 `G18: refusing to append through a symlinked real.md`（且错误消息误将目标名打印为解析后的 `real.md`）。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/lib/write.ts` 的 `appendContained` 先调用 `assertContainedPath(rootDir, targetFile, { rejectSymlinks: options.rejectSymlinks ?? true })` 得到已校验的规范路径 `target`，但随后却用未规范化的 `openTarget`（即原始 `link.md`）配合 `O_NOFOLLOW` 调用 `fs.openSync`。因此即使 `rejectSymlinks: false` 已放行合法内链，`O_NOFOLLOW` 仍触发 `ELOOP` 并被包装为 `G18`。

boundary：默认 `rejectSymlinks: true` 时仍必须拒绝一切符号链接；越界符号链接无论选项如何都必须由 `assertContainedPath` 拒绝 `G18`。

## 复现

```ts
fs.writeFileSync(path.join(wdir, 'real.md'), 'hi\n')
fs.symlinkSync('real.md', path.join(wdir, 'link.md'))
appendContained(wdir, 'link.md', 'more\n', { rejectSymlinks: false })
```

- Observed: 抛出 `G18: refusing to append through a symlinked real.md`。
- Expected: 在 `rejectSymlinks: false` 且符号链接目标留在 `rootDir` 内时成功追加到 `real.md`。

## 本该红的检查

现有 `appendContained` 测试仅覆盖默认 `rejectSymlinks: true` 分支，未测试 `rejectSymlinks: false` 下的合法 case 内符号链接。

## 修复编组

- 编组: cluster
- 共同契约: `src/lib/write.ts` 的受控写入原语必须与 `assertContainedPath` 及目标规范路径保持一致，不静默丢数据或错误拒绝合法内链。
- 同组: BUG-994（primary）

## 修好判据

- 永久回归: `tests/lib/run/transaction-matrix.spec.ts` :: appendContained honours rejectSymlinks false for in-case symlink targets

## 红绿证据

- 不修（与既有安全不变量冲突）：`tests/lib/gates/artifact-gates.spec.ts:924` 明确要求 `appendContained(runDir, 'logs/checks-link.md', 'via-link\n', { rejectSymlinks: false })` 通过 `O_NOFOLLOW` 拒绝一切符号链接叶子（抛出 `/G18|symlink|ELOOP/i`）。因此保留 `O_NOFOLLOW` 纵深防御，不放宽 `openTarget`。

## 修复关联

- `packages/bizsim-pack/src/lib/write.ts`（`appendContained`）
- `packages/bizsim-pack/src/lib/paths.ts`（`assertContainedPath`）
- `tests/lib/run/transaction-matrix.spec.ts`
