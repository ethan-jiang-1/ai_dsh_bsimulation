---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: gate-scope-structure
---

# BUG-102: a live CHANGELOG names a test path that no longer exists

## 症状

`packages/bizsim-pack/CHANGELOG.md` 是发布物里读者会读的活载体，它在 0.5.4 的
"Evidence" 段里按 `tests/checks/` 下的老位置写了一个测试文件名；这个路径不存在（文件
现在在 `tests/checks/release/tag-artifact.test.mjs`），读者按这句去找证据会得到 404。

违反的契约：[checks/gates/docs-links.mjs](../../checks/gates/docs-links.mjs) 的自述
"a stale one reads as 'that file is gone' to a fresh agent"，以及
[docs/surface-contract.md](../../docs/surface-contract.md) 的迁移教训——活载体必须可解析。
补丁自述 `checks/` 的 link gate 只扫 live carrier；CHANGELOG 是活载体，却没有被扫。

Observed：`grep "tag-artifact.test.mjs" packages/bizsim-pack/CHANGELOG.md` 命中的路径
不存在，`checkDocsLinks(repo)` 仍 `{ ok: true }`（roots 列表里没有这个文件）。
Expected：红，错误命名这条死路径；修好后该路径指向现存的测试文件。

## 根因

Trigger：2026-11-16 的测试树重组（`054833c`）把 `tests/checks/` 下的 `.test.mjs` 收进
`tests/checks/<subject>/`。Mechanism：`checks/gates/docs-links.mjs` 的 `checkDocsLinks`
只扫描一份手写 roots 列表（`docs`、`checks`、`tests`、`probes`、`tools`、`snapshots`、
`_backlog/...`、`openspec`、pack 的 `src/scripts/scaffold`），`packages/bizsim-pack/CHANGELOG.md`
不在其中；`terms` 的 `LIVE_FILES` 里却单独列了它——两份"活载体"清单各自维护、已经分叉。
于是这条路经搬动只留下一个死路径，没有任何门禁观察它。Owner：`checks/gates/docs-links.mjs`。

Boundary：`packages/bizsim-pack/CHANGELOG.md` 的版本段与 install literal 检查不变；
`_dist/安装手册.md` 与 presets 的 SKILL 文档在扫描进 scope 后必须仍绿（已实测）。
Falsifier：把 CHANGELOG 的路径改回死路径，永久回归必须红。

## 复现

```sh
grep -n "tag-artifact.test.mjs" packages/bizsim-pack/CHANGELOG.md
ls tests/checks/tag-artifact.test.mjs            # No such file
ls tests/checks/release/tag-artifact.test.mjs    # exists
node --input-type=module -e "import { checkDocsLinks } from './checks/gates/docs-links.mjs'; const r = checkDocsLinks(process.cwd()); console.log(r.ok, r.errors.length)"
```

Observed：`{ ok: true, errors: 0 }`（文件根本不在扫描范围）。
Expected：路径指向 `tests/checks/release/tag-artifact.test.mjs`，并有一个永久回归在路径
再次失效时红。

## 本该红的检查

`docs-links`。漏的是**空间**：载体不在扫描 roots 里，所以断言、执行、类型都没机会发生。
根因位置与 [BUG-099](BUG-099-docs-links-install-manual.md) 相同（手写 roots 列表），
本卡是那个机制暴露出的第二个实例。

## 修复编组

- 编组: cluster
- 共同契约: a gate's scope is the class of live members, discovered by rule, not a hand-maintained list that can omit one.
- 同组: BUG-099（primary）, BUG-100
- 不并组: BUG-096/097/098/103 是"观测"族（匹配是不是文件、扫描是不是空）；BUG-101 是"身份"族（redirect 指向哪个产品）。

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the pack CHANGELOG names tests that exist`
  同时保持 `release` 的版本/tarball/SHA-256/baseline 检查绿；CHANGELOG 的版本段与其它事实行不改。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/docs-links.mjs`（载体范围）与 `packages/bizsim-pack/CHANGELOG.md`
（这条路径）。同类位置：`presets/**/SKILL.md`、`_backlog/AGENTS.md`、`CLAUDE.md` 同样在旧
roots 之外，修好后一并进入默认扫描且已实测为绿。
