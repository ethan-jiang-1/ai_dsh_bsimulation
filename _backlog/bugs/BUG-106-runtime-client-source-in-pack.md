---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: pack-runtime-surface
---

# BUG-106: the published pack ships 166 KB of client source the runtime never loads

## 症状

发布 tarball 是 274,189 bytes；其中 `src/client/` 的 18 个 source module（不含
`client.js`）共 **166,681 bytes = 60.8%**。但 runtime 的 import graph（从
`src/index.js` + `scripts/bsim/cli.mjs` 出发，90 个文件）**没有到达任何**
`src/client/*.mjs`；host 只按 `exports['./client']` 加载
`src/client/client.js`，而后者是自包含的 `__ModuleLoader__.load` bundle。
这 166 KB 是 `pnpm build:client` 的输入，不是 runtime 的输入。

## 根因

[packages/bizsim-pack/package.json](../../packages/bizsim-pack/package.json) 的
`files: ["src/**"]` 把 client source 和 `src/client/README.md` 一起打进 tarball；
host half 是 source-mode，但 client half 已经是生成 bundle，source 只在
`tests/contracts/client-modules.spec.mjs` / `tools/build/client.mjs` 这类开发入口里用。
owner：pack `files` + `checks/release/artifact.mjs` 的 declared surface。
boundary：`src/client/client.js` 必须继续 ship；`src/index.js` 和 host half 的
source-mode 不变。证伪：把 client source 从 tarball 去掉，runtime graph / pack-install
仍绿，这个观察就成立。

## 复现

```sh
node runtime/tmp/explore/runtime-boundary/probe-runtime-boundary.mjs
# clientSourceFiles 18, clientSourceBytes 166681, tarballBytes 274189, clientReached []
tar -tzf _dist/dsh-bizsim-pack-0.5.6.tgz | grep '^package/src/client/'
```

Expected：发布的 pack 只带 `client.js`（以及显式声明为 runtime 的文件）；observed：
18 个 source module + README 一起进入 274 KB 的 tarball。

## 本该红的检查

`pack-artifact` / `artifact-clean` 只检查 required files 和 `files` 声明，**没有**
“runtime import graph 到达不了的 source 不得进入发布物”的断言。`pack-install`
可以全绿，因为它从不加载 client source。

## 修复编组

- 编组: cluster
- 共同契约: the published pack carries only what the runtime needs: no build inputs, no dated record, and no repository-only path in a shipped document.
- 同组: BUG-107-runtime-dev-docs-in-tarball
- 不并组: BUG-108/115 是安装指引（已归档）；BUG-109/110/111 是 runtime 手册；本组是发布物内容。

## 修好判据

- 永久回归: `tests/checks/release/artifact-clean.test.mjs` :: `the published pack does not ship client source the host never imports`
  同时保持 `src/client/client.js` 在 `files`/tarball；`src/index.js`、`src/lib`、
  `src/cockpit`、`src/hitl`、`src/host` 仍 source-mode。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/package.json`（`files`）+
`checks/release/artifact.mjs`。同类位置：`src/client/README.md`（开发文档，见
[BUG-107](BUG-107-runtime-dev-docs-in-tarball.md)）。若某个 client source 被 host
直接 import，先把它加入 required set，再决定是否公开 source-mode。
