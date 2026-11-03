---
status: 推敲中
opened: 2026-11-03
type: Task
---

# Issue: 发布 0.4.0 与 hosted market index

## 问题与期望结果

`npm view dsh-bizsim-pack` 返回 **E404**，仓库里没有 `market-index.json`（只有生成器
`checks/release/market-index.mjs` 与它的测试）。DSH 生态的两条主入口——registry 安装、Plugins 页
Discover——因此都不可用，发行只能停在"本地 tarball"。

期望：`npm view dsh-bizsim-pack version` 返回 `0.4.0`，且 README 的安装段点名真实 URL。

## 当前情况

- 包本身可发布：`npm pack --dry-run` 164 files / 211,867 B / `bundled: []` / 无 `private` / 无 `bin`。
- 阻塞在环境与凭据：本机 `~/.npm/_cacache` 是 root-owned，`npm` 直接跑会 `EPERM`（可用
  `--cache /tmp/...` 绕过）；真正的 registry 发布仍缺凭据与授权。
- `engines.dsh` 已有上下限，符合 market 格式对每个版本 `engines.dsh` 的期望。

## 期望的验收

- 发布 0.4.0，`npm view` 可取；
- 生成并托管 `market-index.json`（format 1），README 写入 URL；
- `checks/release/market-index.mjs` 有对应验证，且不与手写的 README 事实漂移。

