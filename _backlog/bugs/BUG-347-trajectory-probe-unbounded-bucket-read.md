---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-347: probe:trajectory decompresses every session in the bucket before applying the catalog filter

## 症状

`probes/analyze/trajectory.mjs`（`pnpm probe:trajectory`）经 `trajectory-diagnose.mjs::loadBucketTree` 对桶里每个目录 `analyzeSession(readEvents(childLog))` —— **整份解压**，然后才按 `parentSession` / catalog 过滤。给它加一个 catalog 帧也不省（25.4 MiB → 24.30 MiB），与 BUG-345 的因果消融形成对比。

数字：N=1000 → 607 份日志 / 24.30 MiB / 607 ms（in-process）；CLI `probe:trajectory --json` 44.0 ms → **2069.5 ms（N=5000，47×）**。

我的独立复跑（N=1000）：`diagnoseRun(run)` 打开 607 份 / 读入 1812 次 / 36.42 MiB / 1385.8 ms。

影响面：这是探针面（`probes/`，不进 CI），不影响产品命令；但它是"探索工具本身在大 home 上退化"，与 C3 的风险假设同源。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
node runtime/explore/c3-2026-12-02/repro/probe-reads.mjs --home runtime/explore/c3-2026-12-02/home/dirty-1000
# diagnoseRun(run) [probe:trajectory]  607 logs / 36.42 MiB / 1385.8 ms
```

证据：`runtime/explore/c3-2026-12-02/evidence/`。

## 本该红的检查

- **有界读**：桶遍历没有"先读头部、再决定解压"的断言；`forEachSessionHeadEvent` 已存在但未用于此。
- **探针自检**：`probe:surface-audit` 不观察探针自身的读取量。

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
