---
status: 已结
opened: 2026-11-03
type: Task
review: skipped
reviewed: 2026-11-07
review_note: retired to trigger T-024: no registry auth or public index URL; not published
---

# Issue: 发布 0.5.0 与 hosted market index

## 问题与期望结果

`npm view dsh-bizsim-pack` 仍返回 **E404**，仓库里没有 `market-index.json`（只有生成器
`checks/release/market-index.mjs` 与它的测试）。DSH 生态的两条主入口——registry 安装、Plugins 页
Discover——因此都不可用，发行只能停在“本地 tarball”。

期望：`npm view dsh-bizsim-pack version` 返回 `0.5.0`，且 README 的安装段点名真实 URL。

## 当前情况

- 当前 pack 是 **0.5.0**（卡片原写 0.4.0）；tarball 已由 `pnpm export-dist` 生成：
  `_dist/dsh-bizsim-pack-0.5.0.tgz`。
- `npm whoami` 返回 `need auth`；本机尚未登录 npm（`~/.npm/_cacache` 的 root-owned 问题可用
  `--cache /tmp/...` 绕过）。发布需要 owner 的凭据与授权。
- 仓库是 **private**（GitHub API 404），`raw.githubusercontent.com` 不能作为公网 index URL；
  本机 `gh` 已登录，但公网投放点仍需 owner 决定。
- 已做 dry-run：`pnpm market:index --published-at <epoch> --out /tmp/market-index-0.5.0.json`
  能生成 format 1 索引，`tests/checks/market-index.test.mjs` 通过。
- 阻塞只剩两件：registry 发布凭据/授权，以及一个可公开访问的 `market-index.json` URL。

## 方案与取舍

- **公共 npm + 公网静态 URL（推荐）**：`npm publish` 后把索引放到 owner 的站点/对象存储；
  之后 DSH 可用 `dsh-bizsim-pack@0.5.0` 安装。
- **私有 registry + 指向它的 index**：需要 registry 地址与凭据；Discover 的可用范围取决于
  谁能访问该 registry。
- **只发布 index（tarball 走公网直链/内网）**：不需要 registry 权限，但 `npm view` 验收项
  不成立，Discover 也装不了；需要改验收标准。

三者都需要“一个 owner 控制的公网投放点”，所以这张卡停在需要人。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: none: 这是交付动作，不是契约变更；发布本身不产生 delta spec
- not_split_because: 只有一个动作，且它的前提在仓库之外
- landing_order: none

## 验收标准

- `npm view dsh-bizsim-pack version` 返回 `0.5.0`；
- 生成并托管 `market-index.json`（format 1），README 写入 URL；
- `checks/release/market-index.mjs` 与测试验证格式，且不与 README 事实漂移。

## 需要人

- 选一个投放方式：公共 npm / 私有 registry / 仅 index（说明是否改验收）。
- 若选公共 npm：请 owner 在本机完成 `npm adduser`（或给出可用的发布 token 配置方式），并
  明确授权 `npm publish _dist/dsh-bizsim-pack-0.5.0.tgz`。
- 提供一个可公开访问的 `market-index.json` URL（仓库是 private，GitHub raw 不可用）。
- 拿到之后：`npm publish` → `pnpm market:index --published-at <epoch>` → 托管 JSON →
  README 写 URL → `npm view` 校验 → `backlog:move --status 已结 --review user ...`。

## 特别处理

- 2026-11-07：不再作为 live backlog 等待。关闭为 `已结`（review: skipped），把重开条件
  交给 trigger **T-024**。这不是“已发布”，只是“不再占 live 卡位”；when 条件满足时
  按 T-024 新建卡执行。

## 落地关联

- change: none (none: 这是交付动作，不是契约变更；发布本身不产生 delta spec)
