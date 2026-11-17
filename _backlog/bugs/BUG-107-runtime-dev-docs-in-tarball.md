---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: pack-runtime-surface
---

# BUG-107: the published pack ships developer READMEs and CHANGELOG with dead dev paths

## 症状

tarball 里有 5 个开发文档：`README.md`、`CHANGELOG.md`、`src/README.md`、
`src/client/README.md`、`scripts/bsim/README.md`。它们大量引用只在**仓库 checkout**
里存在的路径，例如：

- `src/README.md` → `tests/contracts/module-surface.spec.mjs`、
  `tests/contracts/doc-structure.spec.mjs`；
- `src/client/README.md` → `tests/contracts/client-modules.spec.mjs`、
  `tools/build/client.mjs`、`tests/lib/cockpit/cockpit.e2e.mjs`；
- `scripts/bsim/README.md` → `tests/contracts/doc-structure.spec.mjs`、
  `tests/cli/surface.e2e.mjs`；
- `CHANGELOG.md` → `tests/lib/host/host-credentials.spec.mjs`、
  `checks/release/artifact-manifest.json`、`runtime/`、`vendor/dsh/...`。

解压 tarball 后这些路径全部不存在；安装用户打开 README/CHANGELOG 会看到死路径和
开发命令。

## 根因

`files: ["src/**", "scripts/**", "CHANGELOG.md"]` 把开发文档打进发布物；npm 又无条件
带 `README.md`。文档里的链接是 repo-relative，只在 checkout 里成立。owner：
`packages/bizsim-pack/package.json`（`files`）+ `checks/release/artifact.mjs`。
boundary：用户需要的安装/使用段保留；开发文档移出 artifact 或改成 pack-relative。
证伪：tarball 内的 inline path 全部能解析，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/runtime-boundary/probe-runtime-boundary.mjs
# devDocs: README/CHANGELOG/src README/src client README/scripts README -> dead tokens
```

或解压后 `grep -R 'tests/contracts' package/src package/scripts`，再 `test -f` 对应路径；
Observed：`tests/`/`checks/`/`tools/`/`docs/`/`_backlog` 都不在 package 内。

## 本该红的检查

`docs-links` 扫仓库时这些路径存在，所以绿；`pack-artifact` 只检查 required files；
没有 gate 扫描 **发布物内部** 的 inline path。`pack-install` 不读这些 README。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-106（the published pack carries only what the runtime needs）
- 同组: BUG-106（primary）

## 修好判据

- 永久回归: `tests/checks/release/artifact-clean.test.mjs` :: `the published pack carries no developer-only README or CHANGELOG path`
  同时保持 `src/client/client.js`、`presets/`、`scaffold/`、`scripts/bsim/cli.mjs`
  等 runtime 文件在 tarball。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/package.json`（`files`）+
`checks/release/artifact.mjs`。同类位置：`src/client/README.md` 和
[BUG-106](BUG-106-runtime-client-source-in-pack.md) 的 client source 是同一类
“开发件进入发布物”；用户安装手册仍以 `_dist/安装手册.md` 为准。
