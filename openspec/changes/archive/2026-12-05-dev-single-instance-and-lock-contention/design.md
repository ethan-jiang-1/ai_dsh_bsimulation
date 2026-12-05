# Design

## Context

- Current owners: `tools/dev/gui.sh` 负责 dev Web GUI 的单实例复用、启动、状态查询与停止；`tools/dev/env.sh` 与 `checks/gates/dev-isolation.mjs` 负责双 home 隔离；`vendor/dsh/packages/session/session-persistence-jsonl/src/lease.ts` 持有原生 `flock(2)` `session.lock`（POSIX 下锁文件释放后留在盘上，仅凭文件存在不能说明正在持锁，必须由 `lsof` 检查活跃句柄）。
- Touched plane: repository dev-environment tooling & policy tests (`deterministic software plane`, `skip_specs: true`, zero changes to `packages/bizsim-pack/` or `vendor/dsh/`).
- Checked rejected: `R-001`, `R-005`, `R-051`, `R-055`

## Goals / Non-Goals

- Goals:
  1. 在 `tools/dev/lib/` 抽出一套零依赖、可测试的纯 Node 单实例与 `session.lock` 归因库，同时服务 `tools/dev/gui.sh` 与后续 `probes/` 诊断工具。
  2. 当 `/bin/ps` 返回 `EPERM` 时，通过 `lsof` 检查端口监听进程是否打开本仓隔离 `DSH_HOME` / 仓库目录句柄来替代 `ps` 父链回溯；无法归因或 `lsof`/`ss` 缺失时绝不返回 `safeToSignal: true`，防止 PID 复用误杀。
  3. 启动新 GUI 前扫描 `DSH_HOME/sessions/**/session.lock` 活跃持锁进程与同 home 活监听进程：默认 fail-loud 阻塞并给出可操作诊断；显式 `--reap-ghosts` 时仅清理经 `DSH_HOME` 强归因且非 3080 的幽灵进程；启动超时退出前同步回收子进程组。
- Non-Goals:
  - 不修改 `vendor/dsh/` 中的 `SessionWriteLease` 或前端 `writer-held` Toast。
  - 不更改 `runtime/gui.state`、`runtime/harness-home` 槽位位置（`R-055`）。
  - 不在此变更内落地跨界面诊断探针（由下一张关联卡承接）。

## Decisions

1. **共享库放在 `tools/dev/lib/`（无 shebang，库而非面入口）**：
   - `parseGuiState(stateFile)` 正确反转义 bash `printf '%q'` 写入的 `?`/`=`/空格，防止 URL 与 workspace 路径解析错位。
   - `assertIsolatedHome(home)` 硬拒绝空路径及位于 global DSH home 内的路径；所有扫描与信号操作均拒绝 port `3080` 与 `pid <= 1`。
   - `checkPidOwnsPort` 分离 `owned`（可用于健康复用判活）与 `safeToSignal`（仅当 `lsof`/`ss` 命中且直接匹配 PID、`ps` 祖孙链匹配或 `ps` `EPERM` 下 `lsof -p` 归因到隔离 `DSH_HOME`/仓库时才为 `true`）。当 `lsof` 与 `ss` 均不可用时，即使配置了本地可达 URL 探针也不允许 `safeToSignal: true`，避免误杀复用 PID。
   - `inspectHomeLocksAndProcesses` 递归收集 `<home>/sessions/**/session.lock`（跳过越界符号链接），分批通过 `lsof -nP -F pcfln` 识别真实活跃持锁进程（而非误判释放后保留在磁盘上的静态 `session.lock` 文件），并结合非 3080 监听进程与 `lsof -nP -a -p <pids> -Fn` 批量归因到隔离 `DSH_HOME`。
2. **冷启动默认 fail-loud + opt-in `--reap-ghosts`**：
   - 相比默认静默强杀，默认 fail-loud 给出 PID / 端口 / 锁路径 / `--reap-ghosts` 指引更安全，不会意外打断开发者正在查看的另一个手起调试会话；需要一键清场时传入 `--reap-ghosts` 即可自动安全清理经强归因的幽灵持锁者。
3. **`tools/dev/gui.sh` 启动超时子进程清理**：
   - 当等待 token URL 超过 60s 超时时，在 `die` 前尝试终止已派生的新进程组 `-$pid`，防止超时本身制造新的幽灵 `session.lock` 持锁者。

## Alternatives

- **默认启动时无条件自动清杀所有同 home 进程**：如果开发者正在另一终端手动运行 `dsh --profile bizsim` 调试，静默强杀会破坏现场；改用默认 fail-loud + 显式 `--reap-ghosts` 兼顾安全与便捷。
- **保留全部逻辑在 `gui.sh` 的纯 bash/awk 中**：bash 对 `printf '%q'` 反转义、JSON 输出、进程多属性批量归因和单测注入都不够稳健；抽出 Node 共享库还可直接被后续只读现场探针复用，遵守 `docs/engineering/surfaces.md`。
- Promote to openspec/rejected/: no (local dev-script defensive engineering already governed by existing R-001, R-005, R-051, and R-055)

## Risks / Trade-offs

- **Risk**: `lsof` 在某些精简或受限环境可能不可用或只返回部分进程信息。
  - **Mitigation**: `lsof` 缺失或失败时显式置 `degraded: true` 与 `safeToSignal: false`，绝不谎报无锁、也不在未验证归属时发信号。
- **Risk**: `tests/checks/dev/fresh-start.test.mjs` 会把 `gui.sh` 复制到独立临时目录测试，若漏复制 `tools/dev/lib/` 共享库会导致新测试目录缺少依赖。
  - **Mitigation**: 同步更新 `freshRoot()` 复制新增辅助库，并在 `gui.sh` 缺失该库时报错退出。

## Migration Plan

none
