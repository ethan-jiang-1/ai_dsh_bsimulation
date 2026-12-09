---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-677: pack-conformance says there is no lib build while the artifact is a prebuilt lib bundle


# BUG-677: pack-conformance says there is no lib build while the artifact is a prebuilt lib bundle

## 症状

The tarball ships lib/index.js, lib/bsim-cli.js, lib/client.js and 103 lib/types/**/*.d.ts entries; package.json `main`/`exports`/`files` point at lib/, and scripts/bsim/cli.mjs imports ../lib/bsim-cli.js when installed. The same doc's §1 and §2 already describe the built lib/ form.

契约：docs/distribution/pack-conformance.md:90-91 — "Source-mode tarball. All runtime files are runnable `.js`/`.mjs`; there is no `lib/` build, and the manifest stays publish-ready"

影响：A publisher auditing the pack against its own publish contract would try to restore 'source mode' (strip lib/, ship .mjs runtime) or reject the built artifact as non-conforming — the exact opposite of what the release actually ships. The stale exception also hides the real rule (lib/ is the shipped runtime) from anyone deciding how to cut or inspect the tarball.

## 根因

期望：A source-mode artifact with .js/.mjs runtime files and no lib/ directory, as the deliberate-exception item states.

文档与实现分叉：`docs/distribution/pack-conformance.md:53 (same doc, six-check table: "`src/index.ts` (built to `lib/index.js`)"); packages/bizsim-pack/package.json:8-21; tarball package/lib/index.js, package/lib/bsim-cli.js, package/lib/client.js, package/lib/types/**`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
tar -tzf _dist/dsh-bizsim-pack-0.6.0.tgz | grep '^package/lib/' | head  ->  package/lib/bsim-cli.js, package/lib/client.js, package/lib/index.js ...; tar -tzf _dist/dsh-bizsim-pack-0.6.0.tgz | grep -c 'lib/types/'  ->  103.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the publish contract describes the shipped lib artifact`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the publish contract describes the shipped lib artifact`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`docs/distribution/pack-conformance.md:53 (same doc, six-check table: "`src/index.ts` (built to `lib/index.js`)"); packages/bizsim-pack/package.json:8-21; tarball package/lib/index.js, package/lib/bsim-cli.js, package/lib/client.js, package/lib/types/**`
