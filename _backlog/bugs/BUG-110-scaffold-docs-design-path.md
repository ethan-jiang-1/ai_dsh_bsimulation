---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: run-manual-self-containment
---

# BUG-110: the run manual points at docs/design/50-run-state.md, which a user case does not have

## 症状

[PHASES.md](../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md)
第 70 行把 `docs/design/50-run-state.md` 当作 phase/gate 的权威：
“The gate column above is a summary; when they differ … `docs/design/50-run-state.md`.”
这份 reference 会被 `initRun` 复制进每个用户 case；用户 case 没有 `docs/`，
模型可能去读一个不存在的仓库设计文档。

## 根因

模型可见的 runtime 手册引用了仓库的 design doc，而不是 case-local 的
`reference/PHASES.md` / `state.json` / gate 输出。owner：
`packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`。
boundary：phase/gate 的运行时权威仍是 `state.json` + `bsim check`；case 内应
自包含或引用 pack 内文件。证伪：用户 case 里有 `docs/design/50-run-state.md`
可读，这条引用就有落点；没有则不该出现。

## 复现

```sh
sed -n '66,73p' packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
tar -tzf _dist/dsh-bizsim-pack-0.5.6.tgz | grep 'docs/design/50-run-state.md'
```

Observed：手册引用 `docs/design/50-run-state.md`；tarball 不含 `docs/`。
Expected：手册引用 case-local 的 contract，或把必要段落复制进 `reference/`。

## 本该红的检查

`doc-contract` 检查 `--gate` 列表和 advance matrix，不检查 run manual 的引用是否
能在 case 内解析；`docs-links` 检查仓库，`docs/design/50-run-state.md` 存在，所以绿。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-109（a runtime manual may cite only case-local or pack-local references）
- 同组: BUG-109（primary）, BUG-111

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the run manual cites only case-local or pack-local references`
  同时保持 `reference/PHASES.md` 的 phase/gate 表与 `phaseGates()` 一致。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `PHASES.md` + `tests/contracts/doc-contract.spec.mjs`。
同类位置：[BUG-109](BUG-109-scaffold-backlog-process.md) 的 `_backlog` 指令和
[BUG-111](BUG-111-scaffold-repo-copy-promise.md) 的 repo-copy 说明，都是
runtime 手册指向仓库开发面。
