---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-680: README and release.md name 0.5.5 as the last tagged release although 0.5.6 is tagged


# BUG-680: README and release.md name 0.5.5 as the last tagged release although 0.5.6 is tagged

## 症状

`git tag --sort=-v:refname | head -4` -> 0.5.6, 0.5.5, 0.5.4, 0.5.3; `git describe --tags` -> `0.5.6-140-g1bf33414`. The same README (line 38) names 0.5.6 as the predecessor, so the status section contradicts itself.

契约：README.md:120 — "`0.5.5` is the last tagged release and keeps its own artifact record"; docs/distribution/release.md:45 repeats it (README.md:121 also says the artifact describes its cut commit, not the `0.5.5` tag)

影响：An operator rolling back, or a release engineer following release.md's 'last tagged release' fact, targets 0.5.5 and its DSH 0.2.0-era artifact instead of 0.5.6 (the real 0.2.1-rc.5 release). The one current-status paragraph is wrong about the version history it exists to state.

## 根因

期望：The last tagged release is 0.5.6.

文档与实现分叉：`git tag 0.5.6 (annotated "BizSim on DSH 0.5.6", ancestor of HEAD; its commit's packages/bizsim-pack/package.json and root package.json both say 0.5.6; _dist/安装手册.md at that tag pins 0.5.6/dsh-v0.2.1-rc.5); README.md:38 already says 0.6.0 "follows `0.5.6`"`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
git tag --sort=-v:refname | head -3  ->  0.5.6, 0.5.5, 0.5.4; git describe --tags  ->  0.5.6-140-g1bf33414; git show 0.5.6:packages/bizsim-pack/package.json | grep '"version"'  ->  "version": "0.5.6".
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-679, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the status section names the real last tagged release`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the status section names the real last tagged release`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`git tag 0.5.6 (annotated "BizSim on DSH 0.5.6", ancestor of HEAD; its commit's packages/bizsim-pack/package.json and root package.json both say 0.5.6; _dist/安装手册.md at that tag pins 0.5.6/dsh-v0.2.1-rc.5); README.md:38 already says 0.6.0 "follows `0.5.6`"`
