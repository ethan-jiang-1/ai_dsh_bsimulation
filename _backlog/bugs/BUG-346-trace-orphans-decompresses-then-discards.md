---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-346: bsim trace --orphans fully decompresses every same-workspace session before discarding it

## 症状

`trace --orphans` 的 `findWorkspaceSessions` 先用日志头判断 cwd 命中 workspace，**命中后立刻整份解压**（`summarizeSessionLog`），最后才用 `workingDirectory` 把它判为"属于别的 run"丢弃。而 `working-directory/change` 就在第一帧里。

数字（N=5000 的脏 home，100 MiB 会话日志）：

- 打开 5064 份日志 / 读入 **161.51 MiB**（大于 home 总字节，因为同 workspace 的 1015 份被读了第二遍）；
- CLI `bsim trace --orphans --json` 45.9 ms → **1302.4 ms（28×）**；
- 输出仍然一致（`count=0`）——纯成本，不改变结论。

我的独立复跑（N=1000）：`findWorkspaceSessions(run)` 打开 1015 份 / 31.18 MiB / 343.3 ms。

契约出处：同一仓库已有有界读 `forEachSessionHeadEvent`（32 events / 1MB），该路径没有用。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
node runtime/explore/c3-2026-12-02/repro/probe-reads.mjs --home runtime/explore/c3-2026-12-02/home/dirty-1000
# findWorkspaceSessions(run) [--orphans]  1015 logs / 31.18 MiB / 343.3 ms
```

证据：`runtime/explore/c3-2026-12-02/evidence/`。

## 本该红的检查

- **有界读**：`--orphans` 路径没有"先头部过滤、再决定是否整份解压"的断言。
- **计数**：没有以"读取字节数"为断言的性能回归面（wall time 受负载影响，不算）。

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
