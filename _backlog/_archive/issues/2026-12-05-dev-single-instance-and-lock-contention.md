---
status: 已结
opened: 2026-12-05
type: Task
review: skipped
reviewed: 2026-12-05
review_note: skip_specs dev-tooling change; AC1: tests/checks/dev/dev-instance.test.mjs (ps EPERM fallback + gui.sh reuse); AC2: tests/checks/dev/dev-instance.test.mjs (ghost session.lock fail-loud + --reap-ghosts + isolation); AC3: tests/checks/dev/dev-instance.test.mjs (PID reuse refusal + missing lsof/ss degradation) + pnpm verify:fast
---

# Issue: 借鉴：dev GUI 沙箱判活加固与同 home 幽灵 session.lock 清理

## 问题与期望结果

借鉴兄弟 DSH 插件仓（`ai_dsh_assitant` 归档卡 `261205-dev-single-instance-and-lock-contention-mechanism`）踩过的同类双实例争抢 `session.lock` 事故：当同一隔离 dev home（`runtime/harness-home`）下存在脱离单实例账本的幽灵 `dsh` 进程，或沙箱限制导致单实例判活误判时，新启动的 dev Web GUI 会顺利绑定到下一个空闲端口（如 `3133`），但用户在浏览器发送消息时会立即触发 DSH 原生 `session/writer-held`（「当前会话已被占用」），导致消息未落盘。

期望在保持本仓 `tools/dev/gui.sh` reuse-first 契约与 `runtime/gui.state` 槽位不变的前提下，补齐两层防御：
1. **沙箱安全的进程/端口判活**：`pid_owns_port` / `healthy` 在 `/bin/ps` 返回 `EPERM` 或 `lsof` 缺失时，不误判活实例为死、也不退化为盲信 `kill -0` 或直接放行（防止 PID 复用误杀无关进程）。
2. **冷启动前同 home 幽灵持锁清理/阻塞告警**：当冷启动或 `--restart` / `--no-reuse` 启动新服务前，扫描 `runtime/harness-home/sessions/**/session.lock` 的持锁进程；若存在仍活且经校验确属本仓隔离 `DSH_HOME` 的幽灵 `dsh` 进程，自动清理或给出带 PID/会话路径的可操作报错，避免静默起出第二个争抢锁的 GUI。

## 当前情况

本仓已有部分基础设施，并非空白，具体如下：
- **已有**：[`tools/dev/gui.sh`](../../tools/dev/gui.sh) 已实现围绕 `runtime/gui.state` 的 reuse-first 单实例账本、`GUI_GROUP` 进程组终止、`pid_owns_port()`（`kill -0` + `lsof`/`ss` + `ps` 父链/PGID 回溯）以及 `BUG-331` 的 `probe_caller_reach()` 沙箱探测（见 [`docs/engineering/dev-environment.md`](../../docs/engineering/dev-environment.md)）。
- **缺口 1（脱离账本的幽灵持锁进程）**：`gui.sh` 只认 `runtime/gui.state` 记录的单个 `GUI_PID`。若发生启动 60s 超时写状态前已拉起后台进程、手工执行 `source tools/dev/env.sh && pnpm -s dsh --profile bizsim`、或 `gui.state` 被清理/被 `--no-reuse` 绕过且旧 `pid_owns_port` 未命中，则旧进程会继续持有 `runtime/harness-home/sessions/**/session.lock`，导致新实例触发 `writer-held`。
- **缺口 2（`pid_owns_port` 的沙箱与缺工具边界）**：[`tools/dev/gui.sh`](../../tools/dev/gui.sh#L362-L394) 在 `lsof` 与 `ss` 均不可用时直接 `return 0`；在 `lpid != target_pid`（如通过 `pnpm -s dsh` 派生子进程监听端口）且 `/bin/ps` 受沙箱限制报 `EPERM` 时，`ps -o pgid=` / `ps -o ppid=` 返回空导致误判健康检查失败，进而误起第二个实例或放弃停旧实例。

## 未决问题（已定案）

1. **幽灵持锁进程默认策略**：默认 **fail-loud 阻塞告警**（输出幽灵 PID、监听端口、持锁 `session.lock` 路径与恢复命令），并提供显式 opt-in `--reap-ghosts` 开关；开启后仅在强校验确属本仓隔离 `DSH_HOME` 且非 `3080` 端口时安全终止幽灵持锁进程。
2. **共享辅助模块**：抽取纯 Node 零外部依赖辅助库置于 `tools/dev/lib/`，供 `tools/dev/gui.sh` 与下游 `probes/analyze/` 共同复用，消除重复 `lsof`/`ps` 解析。

## Change map

- change_count: 1
- changes: `dev-single-instance-and-lock-contention`
- why_this_many: single cohesive dev-tooling change covering shared home/lock attribution helper, `gui.sh` sandbox-safe health/stop/ghost-lock guards, docs, and policy tests.
- not_split_because: helper library and `gui.sh` caller share one atomic operational contract; splitting leaves half-wired guards.
- landing_order: 1/1 (prerequisite for `2026-12-05-dev-tab-live-incident-probe`)

## 下一步

- 已定性，按 `dev-single-instance-and-lock-contention` 变更推进落地；归档后作为 `2026-12-05-dev-tab-live-incident-probe` 的前置依赖。

## 方案与取舍

- **已排查禁区与挂起条件**（[`openspec/rejected/platform.md`](../../openspec/rejected/platform.md)、[`openspec/rejected/repo.md`](../../openspec/rejected/repo.md)、[`openspec/triggers.md`](../../openspec/triggers.md)）：
  - **R-001（`vendor/dsh` 绝对只读）**：不修改上游 `vendor/dsh` 的 `session/writer-held` 或 `InputBar.tsx` Toast 逻辑。
  - **R-005（双 home 铁律）**：所有 `session.lock` 扫描与进程校验严格限定在当前仓库隔离的 `DSH_HOME`（`runtime/harness-home`），绝对禁止探测或信号操作 `~/.dsh` 或 `:3080` 进程。
  - **R-051（面边界）**：进程/锁清理属于 `operate`（放在 `tools/dev/`），不放到 `checks/` 或 `probes/`。
  - **R-055（保留稳定 `runtime/` 根槽位）**：不引入 `runtime/state/start/instance-*.json`，继续沿用本仓已稳定的 `runtime/gui.state` 槽位（见 [`docs/engineering/repo-hygiene.md`](../../docs/engineering/repo-hygiene.md)）。
  - **防 PID 复用误杀**：借鉴对端的关键底线——绝不退化为「`kill -0` 活着就杀」；当 `ps` 因沙箱 `EPERM` 失败时，仅基于隔离 `DSH_HOME` 内打开文件句柄（`lsof` 命中 `DSH_HOME` / `vendor/dsh`）或已记录 URL 本地可达性做等价强校验，校验不通过一律拒绝发信号。
- **未命中 `openspec/triggers.md`**：本需求属于本地开发脚本 `tools/dev/` 稳定性加固，不涉及产品功能扩边。

## 验收标准

- **AC1（沙箱 `ps` 受限不误判）**：当 `/bin/ps` 返回 `EPERM`（可用 stub `ps` 在临时隔离目录下复现）而进程实际监听记录端口且属于本仓隔离 `DSH_HOME` 时，`gui.sh` 复用/状态校验仍识别其存活，不另起第二个实例。
- **AC2（同 home 幽灵持锁防御）**：在隔离 temp `DSH_HOME` 中制造一个脱离 `gui.state` 但持有 `sessions/<id>/session.lock` 的假/孤立进程（经本仓 `DSH_HOME` 校验可归因），启动流程可准确识别并处理，同时绝不误伤无关 PID 或 `~/.dsh` / `:3080`。
- **AC3（防误杀与无锁/无工具降级）**：当账本 PID 已被无关进程复用或 `lsof` 无法确认归属时，拒绝发送 `SIGTERM`/`SIGKILL` 并给出明确诊断信息，隔离单测与 `pnpm verify:fast` 全绿。

## 落地关联

- change: `dev-single-instance-and-lock-contention` (archived 2026-12-05)
