# Issue: pack 分发契约 — 从 dev install 到可交付 artifact

> 立卡: 2026-10-25 | 状态: 已完备 | 类型: Task

## 问题与期望结果

`packages/bizsim-pack` 目前只在开发仓里以 `link:` 安装；没有一个可复现的发布物契约。期望：任何人拿到一个 tarball（或目录），在干净 DSH profile 里安装后，能证明 bundle 行、presets、skills、client、bsim 都来自这个版本；升级/卸载不破坏 case；装进已有 profile 的行为是显式的。

## 当前情况

- `package.json` 仍 `private: true`，入口是 source-mode；pack README 自己写 npm publish later。
- `release` gate 只查两个 version + tag；`pack` gate 只查结构；`pnpm verify` 绿不证明 tarball 可装。
- `packages/bizsim-pack/dsh-bizsim-pack-0.1.0.tgz` 是旧包（64 个条目，无 cockpit/client/hitl，旧模板）；pack README 还写 "No client bundle"，与 manifest 的 `./client` 矛盾。
- 缺 `license`、`repository`、`engines.dsh`；`dsh.compatibility.dshReleases` 不是 DSH 读取的字段，真正执行的是 `engines.dsh` / dsh peer ranges。
- `cordis.patch.yml` 改 profile 全局行（默认 preset、禁用 subagent、插入 agent-team）；文档只写 "one-of-two"，没有安装时检测。
- 无 upgrade/uninstall 契约；L2 证据是 2026-10-22 的旧包，不是本轮发布物。

## 决策

- **发布渠道**：tarball 一等；npm publish 本轮不做。保留 `private: true`，但补齐 npm 所需元数据（`license`、`repository`、`engines.dsh`、`publishConfig`），发布决策单独再开。
- **兼容声明**：`engines.dsh` 是唯一宿主执行来源；`dsh.compatibility.dshReleases` 删除，或由 gate 校验与 `engines.dsh` 一致，不保留第二真相。
- **profile 共存**：`bsim doctor --profile <p>` 检测 one-of-two 和缺失行；安装脚本/文档先检查，不假装能拦截 `dsh plugin add`。
- **source-mode**：不为 npm 引入 build；DSH 能加载 `src/index.js`。若未来上 npm，再单独决定 `lib/` build。

## 方案与取舍

- 只补文档：不解决 artifact 可验证性，否决。
- 直接 npm publish：需要 build、license、repo、版本承诺；本轮非必需。
- 推荐：tarball 作为一等发布物；补 `engines.dsh`/license/repository；加 tarball 内容 gate + clean-profile smoke；npm 只做元数据就绪。理由：DSH 支持 tarball 安装，当前 source-mode 可加载，不需要为了发布引入 build。

## 验收标准

- 当前源码 `pnpm pack` 的 tarball 包含 `src/client/client.js`、`src/cockpit/*`、`src/hitl/*`、`presets/**`、`workspace/**`、`cordis.patch.yml`，不含 case 数据或旧 tgz。
- 干净 profile `dsh plugin add file:<tarball>` 后 `--dump-config` 含 `preset-*`/`agent-team`/`bizsim-hitl-answerer`，并能完成一次 headless turn。
- 安装进已有 profile 时，one-of-two 冲突可检测；uninstall 后 bundle 行和 preset 行消失，case 不受影响。
- `pnpm verify` 含 release artifact gate；文档写清 install/upgrade/uninstall。

## Change map

- change_count: 1
- changes: pack-distribution
- why_this_many: one artifact-and-install contract; the tarball, manifest, doctor, and smoke are the same acceptance surface and land together.
- not_split_because: artifact shape and profile install are one acceptance surface: a tarball that installs but changes a foreign profile is not a valid distribution.
- landing_order: metadata + engines.dsh -> tarball gate -> clean-profile smoke -> doctor/coexistence -> docs.

## 落地关联

- change: pack-distribution (2026-10-25, proposed)
