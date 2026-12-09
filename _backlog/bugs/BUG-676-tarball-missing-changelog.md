---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-676: The release doc promises a CHANGELOG in the tarball the artifact does not ship


# BUG-676: The release doc promises a CHANGELOG in the tarball the artifact does not ship

## 症状

`tar -tzf _dist/dsh-bizsim-pack-0.6.0.tgz | grep -i changelog` prints nothing; package root has only README.md, LICENSE, package.json. npm auto-includes README, not CHANGELOG, and `files` does not list it.

契约：docs/distribution/release.md:184 — "The tarball also carries `CHANGELOG.md`: the upgrade notes a person reads before reinstalling."

影响：An operator upgrading from the handoff tarball is told the notes they must read before reinstalling are inside that tarball; offline (the stated reason for the handoff channel) those notes are absent, so the upgrade decision is made without the documented source. The release gate's changelog requirement also gives a false sense that the artifact ships it.

## 根因

期望：Unpacking dsh-bizsim-pack-0.6.0.tgz yields CHANGELOG.md whose ## 0.6.0 section carries the 0.2.1→0.2.2 upgrade notes (the repo has packages/bizsim-pack/CHANGELOG.md with that section and checks/gates/release.ts:140 requires it).

文档与实现分叉：`packages/bizsim-pack/package.json:8-21 (files list omits CHANGELOG.md; _dist/dsh-bizsim-pack-0.6.0.tgz has no package/CHANGELOG.md)`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
tar -tzf _dist/dsh-bizsim-pack-0.6.0.tgz | grep -iE 'changelog'  ->  no output (exit 1). tar -tzf _dist/dsh-bizsim-pack-0.6.0.tgz | grep -E 'package/(README|LICENSE|package.json|CHANGELOG)' -> package/LICENSE, package/package.json, package/README.md only.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the pack tarball ships the changelog the release doc promises`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the pack tarball ships the changelog the release doc promises`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/package.json:8-21 (files list omits CHANGELOG.md; _dist/dsh-bizsim-pack-0.6.0.tgz has no package/CHANGELOG.md)`
