---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-defect-class-truth
family: path-identity-noncanonical
---

# BUG-1140: classAssetProblems lets a glob asset escape the repo via [.][.] character class

## 症状

fixture repo 的父目录有 `outside.spec.ts` 时，class 行 `asset: '[.][.]/outside*.ts'` 的
`classAssetProblems(root, …)` 返回 `[]`、`classGateErrors` 返回 `[]`——glob 实际匹配到了 repo 外的文件。
守卫只拒 `path.isAbsolute(token)` 或字面 `..` 段；Node 24 的 `fs.globSync` 会把 `[.][.]` 展开成 `..`。

```text
$ pnpm exec tsx runtime/bughunt/new-governance/probe-glob-escape.ts
classAssetProblems: []
classGateErrors: []
```

## 根因

与 BUG-1139 同源的 lexical containment 模型，外加 glob 元字符展开：`classAssetTokens` 会按逗号切开
`{..,tests}/*.ts` 之类，但 `[.][.]` 不含分隔符、能通过。边界：不含 `*` 的 token 走 `assetFileProblem`，
不受影响；只匹配 repo 内文件的 glob 正常。

owner: `tools/backlog/defect-class.ts`（`classAssetProblems` / `classAssetTokens`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/new-governance/probe-glob-escape.ts
# actual: classAssetProblems: [] ; classGateErrors: []
```

## 本该红的检查

assertion face：glob 测试只用了字面 `../../etc/host*`（含 `..`）、一个合法 glob、一个不匹配的 glob；
没有 glob 语法层面的 containment 用例。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: path-identity-noncanonical
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— `[.][.]/…` 一类 glob 必须被拒或解析后逐目标 containment。
- 保持绿色: 合法 glob（`tests/**/*.spec.ts`）仍通过。

## 红绿证据

未落修（调查中）。

## 修复关联

- `tools/backlog/defect-class.ts`（`classAssetProblems`）
- 来源：Round 8 new-governance hunter。
