---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-345: bsim trace --json scans every session in the workspace bucket when the parent has no subagent/catalog frame

## 症状

Lead 日志里没有 `subagent/catalog` 事件时，`childSessionCandidates` 落到"桶规则"：把 linked 会话**所在 workspace bucket 的全部 session 目录**当候选，逐个读日志头。DSH 按 workspace 路径分桶，所以一个项目的历史会话全在同一桶，读量随 home 线性增长。

同一份 run 数据、只差 home 里的会话日志（in-process fs 计数，与机器负载无关）：

| home | 打开的候选日志 | 读入 | `traceFacts`（= `bsim trace --json`） |
|---|---|---|---|
| 空 home | 1 | 0.00 MiB | 3.3 ms |
| N=100 | 63 | 1.31 MiB | 7.3 ms |
| N=1000 | 607 | 12.13 MiB | 33.2 ms |
| N=5000 | 2940 | 62.61 MiB | 380 ms |

CLI 端 wall（交错采样、min of 3）：`bsim trace --json` 178.7 ms → **2217.3 ms（12.4×）**；`bsim check --gate trace` 45.1 → 255.9 ms。

**因果消融**：同一份 N=1000 home，只给 linked 日志追加一个 109 字节的 `subagent/catalog` 帧（`mode:'external'`、无 childId，候选列表仍为空、输出不变）→ 打开的日志 **607 → 1**，读入 **12.13 MiB → 0.00 MiB**。这是路径切换的因果证明，不是相关性。

**真实数据佐证**：本仓库 dev home 里随机 40 份真实日志，40/40 都没有 `subagent/catalog` → 桶回退是常态路径，不是 legacy 边角。

契约出处：`childSessionCandidates` 自己的注释"bounded to what the parent itself accounts for … the read is bounded by this case rather than by the DSH home"；作战卡 C3 Oracle「耗时不能随 home 大小线性增长」；BUG-335 是同一个用户可见命令的上一处线性读。

同族：BUG-346、BUG-347、BUG-356（"会话日志读取无界/粒度不一致"家族，owner 与入口各异）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
node runtime/explore/c3-2026-12-02/repro/probe-reads.mjs --home runtime/explore/c3-2026-12-02/home/dirty-1000
# 我的复跑：childSessionsForRun 607 logs / 12.12 MiB / 788.6 ms；traceFacts 607 / 12.13 MiB / 253.4 ms
node runtime/explore/c3-2026-12-02/repro/add-catalog.mjs --from runtime/explore/c3-2026-12-02/home/dirty-1000 \
  --to runtime/explore/c3-2026-12-02/home/dirty-1000-catalog
# 同一读数：607 → 1 logs、12.13 → 0.00 MiB
```

证据：`runtime/explore/c3-2026-12-02/evidence/`（`--verify` 自检 999/999、4999/4999 条目落在声称的类别里；大日志是真合法多帧 zstd，非 BUG-336 的假毒药）。

## 本该红的检查

- **有界读**：BUG-335 的"有界"断言只覆盖 `subagent/catalog` 存在的路径；桶回退分支既没有界，也没有测试。
- **性能回归**：BUG-336 修了毒药日志，但没有一条"同输出下读取量不随 N 增长"的计数断言。

## 修复编组

- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

- 永久回归: <file> :: <test title>

## 红绿证据

- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。 -->
