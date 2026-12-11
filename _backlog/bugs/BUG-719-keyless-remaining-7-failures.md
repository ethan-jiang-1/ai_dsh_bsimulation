---
status: 调查中
opened: 2026-12-11
severity: P1
fix: none
family: none
---

# BUG-719: keyless 修好原生 addon 后仍有 7 个 CI-only 失败

## 症状

BUG-718（缓存不含 `native/system/packages/*/bin`，宿主起不来）修复后，同一 job 的
`pnpm test:coverage` 从 **22 failed / 2673** 降到 **7 failed / 2675**，`Cannot find module …/system.node` 消失；
但 `combined line coverage 14.54% (1590/10934)` 仍低于 90% 门槛，job 依旧红。

本地同一 commit 跑 `pnpm test`（无 `--coverage`）是 284 files / 2673 cases 全绿。

参照：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48718939629>（keyless job）。

## 根因

未定。已排除：

- ~~原生 addon 缺失~~（BUG-718 已修，该报错消失）。
- ~~浅克隆~~（BUG-716 已修，`verify` 已能在 CI 上通过）。
- ~~CI=true~~（本机实测对 `dsh-agent-loop-host.spec.ts` 无影响）。
- ~~单个 suite 的覆盖率插桩~~（本机带 `--coverage` 跑同一 suite 11/11 通过）。

待区分：

1. 覆盖率数字本身：CI 只覆盖 14.5% 的 pack 源文件，本地却曾达到门槛以上——差异可能在
   `BSIM_COVERAGE_SCOPE=all` 下哪些 lane 真正加载了模块（7 个失败 suite 未加载会拉低，但 14% 远低于 7/284 的比例）。
2. 7 个失败的共同点（是否为同一宿主启动路径或同一 fixture）。
3. runner 环境（临时目录、HOME、并发）。

## 复现

1. 推送任一 commit 到 `master`；
2. `keyless` 走完 vendored 构建与 `verify`；
3. `pnpm test:coverage` → 7 failed，coverage 14.54%。

本地对照（已实测）：`pnpm test` → 284 files / 2673 cases 全绿。

## 本该红的检查

`可见性`：覆盖率门槛与 7 个失败在本地不可见（本地无 `--coverage` 全量通过），CI 是唯一观测面。

## 修复编组

- 编组: solo
- 共同契约: none: 尚未定位到机制
- 同组: none
- 不并组: BUG-718（原生 addon 缺失）——已修且已把 22 降到 7，属上游一层；本卡是其后暴露的下一层

## 修好判据

待定（先取 7 个失败的名称与共同点，再决定）。

## 红绿证据

待定。

## 修复关联

待定。
