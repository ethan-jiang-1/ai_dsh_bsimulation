---
status: 推敲中
opened: 2026-11-03
type: Task
---

# Issue: Tests 的目录与测试类型对齐

## 问题与期望结果

`tests/README.md` 的类型表写着 `lib/` = unit、`cli/` = 端到端，但 **19/55 个 `lib` suite 会 spawn 真 CLI**
（`comparison-set` 22 次、`human-control` 30 次、`research` 27 次），反向也错：`cli/workspace-resolve`
是纯 unit，`installation/home-resolution` 与 `profile-patch` 不安装任何东西，而真正的安装正例在
`tests/checks/install-gate.test.mjs`。

期望：目录 = 类型，并由一条守卫检查；`fixture` 与 `type` 不一致时 CI 红。

## 当前情况

- 第三轮大扫除的复测把它列为 D5 唯一未动的 B+ 项。
- 守卫已有两半：`doc-structure` 检查"每个 suite 在地图里"、`suite-discovery` 检查"每个 suite 会被跑到"；
  缺的是"这个 suite 的**类型**和它的目录一致"。
- 判据必须能从源码判定，不能靠自觉。可行判据：一个 suite 若 import 了 `helpers/run.mjs` 的 `bsim()`
  或直接 `spawnSync`，它就不是 unit。

## 期望的验收

- 一条守卫按上述判据扫描，`tests/lib/**` 里出现 spawn 就红；
- 搬迁后 `tests/README.md` 的类型表与目录 1:1；
- `pnpm test` 全绿，且套件数量不变。

