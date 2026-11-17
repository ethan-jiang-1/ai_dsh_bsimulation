---
status: 修就绪
opened: 2026-11-18
severity: P1
fix: pack-identity-surface
---

# BUG-118: the pack identity digest covers files the artifact does not ship

## 症状

`pack-runtime-surface` 让 tarball 只带 `src/client/client.js`（不再带 19 个 client 源码）
且不带 `CHANGELOG.md`。此后完整 `pnpm verify` 的 `pack-install` 红：

```
tarball install changed pack identity:
source 48984e02…, installed cba4e6c9…
```

[checks/release/profile-smoke.mjs](../../checks/release/profile-smoke.mjs) 比较源树的
`packIdentity` 与安装副本的 `packIdentity`；两者本应描述**同一个发布物**，现在却描述
"checkout 的全部文件" vs "tarball 的文件"，所以必然不等。

违反的契约：[distribution](../../openspec/specs/distribution/spec.md) 的
"Pack identity records behavior and assets separately"：identity 是"the complete installed
surface"的摘要，安装副本与源必须一致；以及 [68-distribution](../../docs/guides/68-distribution.md)
"the tarball is the runtime surface"。

## 根因

`packages/bizsim-pack/src/lib/pack-id.mjs` 的 `SURFACE`/`BEHAVIOR_SURFACE`/`ASSETS_SURFACE`
用目录名（`src`、`scripts`、`presets`、`scaffold`）收集**所有**文件，不看
`package.json#files`；`digestOf` 对收集到的文件全量 hash。于是：
- `src/client/*.mjs`（19 个）在源树里、不在 tarball 里 → 摘要不同；
- `CHANGELOG.md` 不在任何 surface 里（root 文件），无影响；
- 任何未来的 `files` 排除都会再次让 identity 与 artifact 脱节。

Owner：`packages/bizsim-pack/src/lib/pack-id.mjs`。Boundary：`behaviorDigest` 仍只覆盖
`package.json`/`cordis.patch.yml`/`presets/`/`src/`/`scripts/`，`assetsDigest` 仍只覆盖
`scaffold/`；真实代码/资产改动仍移动对应摘要；同一版本下源与安装副本相等。
Falsifier：安装同一 tarball 后 identity 相等，这个观察就不成立。

## 复现

```sh
DSH_BIN="$(type -P dsh)" pnpm verify           # pack-install: tarball install changed pack identity
node --input-type=module -e "
import { packIdentity } from './packages/bizsim-pack/src/lib/pack-id.mjs';
console.log(packIdentity().digest);
"
```

或用两个目录模拟：源树 vs 去掉 `src/client/*.mjs` 的副本，`digest` 不等，而两者
`exports` 与运行行为相同。

## 本该红的检查

`pack-install`（`profile-smoke.mjs`）已经抓到了——它是本卡的红面。缺的不是新检查，而是
identity 的定义：它应覆盖"发布物"，不是"checkout"。

## 修复编组

- 编组: solo
- 不并组: BUG-106/107 是发布物内容（已归档）；本卡是 identity 的输入集合，owner 在 `pack-id.mjs`。

## 修好判据

- 永久回归: `tests/lib/case/pack-id.spec.mjs` :: `the identity digest covers only the files the artifact ships`
  同时保持 `behaviorDigest`/`assetsDigest` 的分离与"scaffold 改动只动 assets"的既有断言；
  源树与"去掉被排除文件"的副本摘要相等；对被包含文件的改动仍然变化。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/pack-id.mjs` 的 `SURFACE`。修法：按
`package.json#files`（按顺序处理 `!` 排除与再包含，加 npm 必带文件）算出 shipped 集合，
`digestOf` 只 hash 该集合内的文件；`behavior`/`assets` 的根不变。
