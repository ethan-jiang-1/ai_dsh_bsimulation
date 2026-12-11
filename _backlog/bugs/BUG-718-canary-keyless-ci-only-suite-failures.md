---
status: 调查中
opened: 2026-12-11
severity: P1
fix: none
family: none
---

# BUG-718: keyless 在 CI 上 22 个用例失败并拖垮覆盖率

## 症状

`keyless` job 的 `pnpm test:coverage` 在同一 commit 上：

- **本地（node 24.23.0，同一棵树）**：`284 file(s) / 2673 executed case(s)` 全绿，exit 0；
- **CI（macos-latest，node 24）**：`22 failed | 2651 passed (2673)`，随后
  `combined line coverage 8.52% is below 90% (932/10934)`、branch 4.44%、function 8.02%。

覆盖率崩塌是**失败的后果**（用例没跑到，模块没被加载），不是独立缺陷。

参照：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48710475079>（keyless job）。

失败清单（CI 日志，按耗时分两类）：

**A. 60 秒超时（宿主/回放类 e2e，共 12 条）**：
`a different recorded tool-call lands a different world`、`breaking the replay mount goes red`、
`dsh-llm-mock-server (0.2.2): non-retryable auth_error fails loud on attempt 1 …`、
`dsh-llm-mock-server (0.2.2): real DSH host + BizSim pack recovers across …`、
`dsh-llm-replay (0.2.2 childFiles + paceMs): multi-role Lead -> analyst delegation …`、
`lead-bsim-init: replays keylessly`、`lead-short: replays keylessly`、
`llm-replay hang + readyFile barrier (0.2.2) …`、`the recorded turn replays through the real host …`、
`the workspace comparison is byte-sensitive`、`self-check reaches a verdict inside its budget`、
`runSelfCheck calibrates all 19 slices …`

**B. 快速失败（setup/生命周期类，共 10 条）**：
`a refused --create leaves the protected root untouched`、`an unreadable ambient DSH_HOME does not change the verdict`、
`dsh-tool-testkit executeToolFixture …`、`prove-red applies the reverse patch …`、
`setup refuses a duplicate Agent Teams layer`、`setup refuses a profile patch that already has the answerer`、
`setup refuses an existing profile that is not a web profile`、`setup rejects invalid profile, data, port, tarball, and dsh`、
`shutdown-drain (host-first)`、`shutdown-drain (loop-first)`

期望：CI 与本地同一 commit 得到同一结论。

## 根因

**未定**。已排除的候选：

- ~~node 版本~~：本地 node 24 全量 `pnpm test` 全绿（284/2673），CI 也是 node 24。
- ~~接线（安装顺序/双 React/浅克隆）~~：BUG-714/715/716 修复后，同 run 的 `verify --strict-warnings` 已 success，
  且 `dom-smoke`/`whole-client` 均 success。

尚待区分的候选（按代价排序）：

1. **vendored 构建缓存陈旧**：本次 run 的 `Build vendored DSH artifacts` 步骤被**跳过**（cache hit），
   keyless 用的 `lib/`、`apps/web/dist`、`native/system/prebuilds` 来自缓存；宿主类 e2e 恰好是在启动 vendored host 时 60 秒挂住。
   本机的构建产物是本地重建的，不受此影响。
2. **runner 环境差异**：CI 上的临时目录、权限、沙箱、`~` 归属与本地不同，setup/生命周期类用例对这类差异敏感。
3. **并发/资源**：CI 上 e2e 占 74.5% 时长（887s/1190s），60 秒超时可能是排队而非逻辑。

## 复现

CI 专属复现（本地不成立）：

1. 推送任一 commit 到 `fix/ci-canary-determinism`；
2. `keyless` job 走完 `pnpm verify --strict-warnings`；
3. `pnpm test:coverage` → 22 failed，覆盖率 8.52%。

本地对照（已实测）：`PATH=…/v24.23.0/bin pnpm test` → `284 passed / 2673 passed`。

## 本该红的检查

`可见性`（visibility）：CI 的 keyless 一个月没能跑完（先是被早期失败挡住，后来被取消），
所以「主套件在 CI 环境上是否绿」这条事实长期没有观测者；本地闸只证明本地树。

## 修复编组

- 编组: solo
- 共同契约: none: 尚未定位到机制
- 同组: none
- 不并组: BUG-714/715/716（已定位的三处接线缺陷）——它们已修复且被独立验证；本卡是修好接线后才暴露出来的下一层

## 修好判据

待定（先在 CI 上区分「缓存陈旧」与「runner 环境差异」：删除 `vendor-build-*` 缓存重跑一次；若转为绿则根因是缓存，
需要把 cache key 绑到更完整的指纹上）。

## 红绿证据

待定。

## 修复关联

待定。
