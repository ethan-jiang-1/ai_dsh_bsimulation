---
status: 需要人
opened: 2026-11-03
type: Task
blocked_by: owner
---

# Issue: 发布 0.4.0 与 hosted market index

## 问题与期望结果

`npm view dsh-bizsim-pack` 返回 **E404**，仓库里没有 `market-index.json`（只有生成器
`checks/release/market-index.mjs` 与它的测试）。DSH 生态的两条主入口——registry 安装、Plugins 页
Discover——因此都不可用，发行只能停在"本地 tarball"。

期望：`npm view dsh-bizsim-pack version` 返回 `0.4.0`，且 README 的安装段点名真实 URL。

## 当前情况

- 包本身可发布：`npm pack --dry-run` 164 files / 211,867 B / `bundled: []` / 无 `private` / 无 `bin`。
- 阻塞 1：本机 `~/.npm/_cacache` 是 root-owned，`npm` 直接跑 `EPERM`（可用 `--cache /tmp/...` 绕过）。
- 阻塞 2：registry 发布需要凭据与授权，不是仓库内能解决的。
- 阻塞 3：hosted index 需要一个可公开访问的 URL，同样由 owner 提供。

## 方案与取舍

- **发布到公共 npm**：需要 token；一次性，之后每个版本同样需要。
- **发布到私有 registry + 指向它的 index**：需要 registry 地址与凭据。
- **只发布 index（tarball 走绝对路径/内网）**：不需要 registry 权限，但 Discover 仍不可用。
- 三者的共同前提都是"一个我们控制的投放点"，所以这张卡停在需要人。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: none: 这是交付动作，不是契约变更；发布本身不产生 delta spec
- not_split_because: 只有一个动作，且它的前提在仓库之外
- landing_order: none

## 验收标准

- `npm view dsh-bizsim-pack version` 返回 `0.4.0`；
- 生成并托管 `market-index.json`（format 1），README 写入 URL；
- `checks/release/market-index.mjs` 有对应验证，且不与手写的 README 事实漂移。

## 需要人

- 需要：registry 凭据与一个可公开访问的 index URL，以及对"发布到哪里"的授权。
- 拿到之后：`npm publish`（或私有 registry），再生成 index 并把 URL 写进 README，
  最后用 `checks/release/market-index.mjs` 校验。
