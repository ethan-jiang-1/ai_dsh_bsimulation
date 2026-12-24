---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-defect-class-truth
family: path-identity-noncanonical
---

# BUG-1139: class asset containment is lexical: a repo symlink to /etc/hosts satisfies assetFileProblem

## 症状

`tests/link.spec.ts -> /etc/hosts` 时，`assetFileProblem(root, 'tests/link.spec.ts')` 返回 `null`，
`classGateErrors` 返回 `[]`。函数注释承诺「a repo-relative path that resolves to a regular file inside
the repo」；`assetFileProblem` 只做字符串 `path.relative` 检查后 `fs.statSync`（跟随符号链接）。
class 行的 `asset` 与第 3 轮 `升格资产` 都共用它。

```text
$ pnpm exec tsx runtime/bughunt/new-governance/probe-symlink-escape.ts
gate errors: []
```

## 根因

containment 检查的是字符串路径，不是解析后的目标：`path.relative(root, full)` 对链接所在位置仍在 repo 内，
而目标在 repo 外。边界：`..` 与绝对路径仍被拒（字符串检查），目录目标仍被 `isFile()` 拒。

owner: `tools/backlog/defect-class.ts`（`assetFileProblem` / `classAssetProblems`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/new-governance/probe-symlink-escape.ts
# actual: gate errors: []
```

## 本该红的检查

assertion face：class asset 测试覆盖 `..`、绝对路径、目录、缺失，但没有 symlink 逃逸用例。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: path-identity-noncanonical
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 指向 repo 外的 symlink 必须判为 `asset` 问题。
- 保持绿色: 合法 repo 内普通文件/目录判定不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/defect-class.ts`（`assetFileProblem` / `classAssetProblems`）
- 来源：Round 8 new-governance hunter。
