---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-678: The pack README both denies and asserts a lib build


# BUG-678: The pack README both denies and asserts a lib build

## 症状

The README both denies and asserts a lib/ build: line 239 says there is none, lines 347/376-379 say the shipped tar is lib/-based (and the tarball confirms lib/).

契约：packages/bizsim-pack/README.md:239 — "- Source-mode: no `lib/` build and no npm publish yet."

影响：The README readers meet first (the npm/pack page) contradicts the compatibility section about what the installed package actually executes; a consumer debugging a load failure or a publisher checking 'source mode' cannot tell whether lib/ is authoritative.

## 根因

期望：One statement of the artifact form in the npm-facing README.

文档与实现分叉：`packages/bizsim-pack/README.md:347 and :376-379 ("The pack ships prebuilt ESM bundles and declarations (`lib/index.js`, `lib/bsim-cli.js`, `lib/client.js`, `lib/types/`)"; "The pack ships compiled runtime artifacts under `lib/`")`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
grep -n "lib/" packages/bizsim-pack/README.md  ->  :239 `no lib/ build`, :347 `prebuilt ESM bundles ... lib/index.js`, :376 `compiled runtime artifacts under lib/`.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the pack README states one artifact form`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the pack README states one artifact form`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/README.md:347 and :376-379 ("The pack ships prebuilt ESM bundles and declarations (`lib/index.js`, `lib/bsim-cli.js`, `lib/client.js`, `lib/types/`)"; "The pack ships compiled runtime artifacts under `lib/`")`
