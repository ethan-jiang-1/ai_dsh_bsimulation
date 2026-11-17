---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: run-manual-self-containment
---

# BUG-109: the run manual tells the model to use _backlog cards and red tests

## 症状

`initRun` 把 `scaffold/templates/run` 复制进每个用户 case；其中
[OPERATIONS.md](../../packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md)
第 169 行说 “A feedback item that changes behavior gets a `_backlog` card and a red test”；
[method-library.md](../../packages/bizsim-pack/scaffold/templates/run/reference/method-library.md)
第 19 行说 “record it in `_backlog/methods/`”。用户 case 没有 `_backlog`，也没有
测试套件；这是把本仓库的开发流程写进 runtime 的模型可见手册。

## 根因

scaffold 的 reference 文档混入了 pack 自己的开发流程（卡片 + red test），而 runtime
的 feedback 落点是 case 内的 `human/FEEDBACK.md` + journal。owner：
`packages/bizsim-pack/scaffold/templates/run/reference/`。boundary：模型仍应记录
feedback、假设、gap；只是不创建 `_backlog`/测试。证伪：用户 case 里有 `_backlog`
或测试目录，这条指令就有落点；没有则不该出现。

## 复现

```sh
grep -n '_backlog' packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md \
  packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace /tmp/x --slug probe --bp ...
grep -R '_backlog' /tmp/x/runs/case-probe/reference
```

Observed：scaffold 含 `_backlog`，init 后 case 的 reference 也有；case 没有
`_backlog`/tests。Expected：run manual 只使用 case-local 的 feedback/journal 路径。

## 本该红的检查

`doc-contract` 检查 case router 的关键标记，不检查 reference 里是否出现
`_backlog`/tests；没有 gate 说 “runtime scaffold 不得引用仓库开发流程”。

## 修复编组

- 编组: cluster
- 共同契约: a model-visible runtime manual references only case-local or pack-local artifacts; it does not instruct the model to use the repository's development process or repo-only docs
- 同组: BUG-110-scaffold-docs-design-path, BUG-111-scaffold-repo-copy-promise
- 不并组: BUG-112/113/114 是 resolver 代码的 dev-only 分支/身份（代码，不是手册）；BUG-106/107 是发布物内容；BUG-108/115 是安装指引

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the run manual does not instruct the model to use _backlog cards or red tests`
  同时保持 feedback 的 case-local 落点（`human/FEEDBACK.md`/journal）和
  `scaffold/AGENTS.md` 的预算（≤60 行 / ≤500 词）。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` +
`method-library.md` + `tests/contracts/doc-contract.spec.mjs`。同类位置：
[BUG-110](BUG-110-scaffold-docs-design-path.md) 的 `docs/design` 引用也是
runtime 手册指向 repo 开发文档。
