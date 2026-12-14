---
status: 已结
opened: 2026-12-14
type: Feature
review: agent
reviewed: 2026-12-14
reviewer: subagent:p3-rev
review_note: PASS (subagent:p3-rev). AC1: DSH-native Lead case-anchor (<=250 B, R-019 read-only) and non-mutating observe+guard retry-breaker verified via host-reanchor-and-breaker.spec.ts (2/2), dsh-plugin-lifecycle, and dsh-host-contracts; AC2: Cockpit detail=process prefers ctx.sessionQuery.traceSession with 1500ms timeout and listChildSubagents fallback via cockpit-process.spec.ts; AC3: 2 /compact eval slices (23 total) + keyless AgentLoop/mock-server recovery regression + T-012 closed, verify 32 gates and all headless lanes PASS.
---

# Issue: DSH-native Lead prompt re-anchoring (T-012), non-mutating retry breaker, and live Cockpit sessionQuery

> 来源研究：[single-agent-harness-borrowing](../../research/2026-12-14-single-agent-harness-borrowing/README.md)（实证矩阵：[empirical-experiments-and-action-matrix.md](../../research/2026-12-14-single-agent-harness-borrowing/empirical-experiments-and-action-matrix.md)）

## 问题与期望结果

### 问题

1. **压缩后态势指南滞后（`openspec/triggers.md` `T-012`）**：`dsh-agent-instructions` 明确声明不追踪 `bash`（如 `bsim advance`）对 `CURRENT.md` 的改动；长会话压缩后模型容易丢失最新阶段与当前决策锚点，而手写提示段又不能污染 KV Cache 静态前缀或子代理。
2. **变参连败 & `dsh-tool-bash` `isError: false` 绕过原生循环提醒（Exp 2B/6C）**：DSH 原生 `dsh-repeat-tool-reminder` 仅对精确同参发出劝告且不阻断；`dsh-tool-bash` 非零退出（`[exit code: 2]`）在规范结果里 `isError` 为 `false`。直接写在 `tools/post-execute` 里篡改工具结果会违反 `host-boundary/spec.md`（`R-006`），而无明确清零规则又会导致合法修复后永久死锁。
3. **Cockpit 异步过程视图未优先利用原生 `ctx.sessionQuery`**：`packages/bizsim-pack/src/host/workspace.ts` 已接入 `ctx.sessionQuery`，但 `src/cockpit/routes.ts` 调用 `buildProcessDetail()` 时仍只走 `src/lib/session-log.ts` 磁盘扫盘回退，未优先消费 `ctx.sessionQuery.traceSession()` 的内存+持久化统一子代理树。

### 期望结果

1. **动态 Lead 只读重锚（结案 `T-012`）**：在 `packages/bizsim-pack/src/host/` 新增 `case-anchor.ts`，经 `ctx.inject(['systemPrompt'], ...)` 可选注册 `ctx.systemPrompt.context({ name: 'bizsim:case-anchor', required: true, interpolate: false, text })`；仅对绑定 active case 的 `lead` 会话输出 `<= 250 B` 单块摘要（子代理与未绑定会话返回 `''`），静态 `sections` 零修改、无新状态文件（`R-019`），压缩替换事件后由 DSH `RuntimeContextProjection` 自动重注最新状态，同变更关闭 `T-012`。
2. **100% 合规 `R-006` 的「观察-守卫分离」变参断路器**：在 `packages/bizsim-pack/src/host/` 新增 `retry-breaker.ts`，通过 `tools/result` 只读观察失败序列（同时识别 `result.isError === true` 与 `SHELL_TOOLS` 的 `detectShellExitFailure` 非零退出码，零篡改工具结果），并在 Phase 1 的 `ctx.tools.guard()` 前置阻断（同类策略拒绝 `>= 3` 次或非只读同错 `>= 4` 次返 `BIZSIM_RETRY_CIRCUIT_BREAKER`）；豁免只读工具（`read`/`read_image`/`glob`/`grep`/`bizsim_state`），遇任何成功调用、`turn/start` 或 `state.json` 变更立即清零，杜绝死锁。
3. **Cockpit 异步路由优先 `ctx.sessionQuery` + `/compact` 故障回放**：`buildProcessDetail()` 保持同步签名并支持可选 `preloadedSubagents`，`routes.ts` 在 `ctx.sessionQuery?.traceSession` 可用时有界优先获取实时+持久化子代理列表、缺失/超时透明退回 `listChildSubagents`；补充 2 条 `/compact` 断点 Eval 切片与 `$0` `dsh-llm-replay` / `dsh-llm-mock-server` 端到端恢复回归。

## 当前情况

- `vendor/dsh/packages/core/agent-loop/src/agent.ts` L300 传递当前 `Agent` 作为 `systemPrompt.assemble` 的 `scope`，`runtime-context.ts` L145–180 在压缩替换后自动重注 `required: true` 上下文；Exp 2C/6B 已实证可行。
- `vendor/dsh/packages/bundle/base/cordis.patch.yml` 已自带 `session-query-sqlite` 与 `goal-round-driver`，包内 `11` 条 `$DSH_HOME` `bizsim-lint-allow` 中的 `5` 条为 `bizsim-host.jsonl`（`R-006` 必需）、`5` 条为离线 CLI `bsim trace`，本卡不虚构清零。

## 未决问题

- none（`T-012` 证据口径、`R-006` 非篡改约束、清零防死锁矩阵与 `buildProcessDetail()` 同步签名兼容均已核实）。

## 下一步

通过 `pnpm openspec:new dsh-native-reanchor-breaker-and-session-query --issue 2026-12-14-dsh-native-reanchor-breaker-and-session-query --domain platform --domain cockpit` 立案，先红后绿并结案 `T-012`。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/platform.md`（`R-001`、`R-006`、`R-008`、`R-059`）、`openspec/rejected/agent.md`（`R-015`、`R-016`）、`openspec/rejected/run.md`（`R-019`、`R-022`）、`openspec/rejected/cockpit.md`（`R-037`）、`openspec/rejected/repo.md`（`R-054`）、`openspec/triggers.md`（**`T-012`**）。

1. **采用「`tools/result` 只读计数 + `ctx.tools.guard()` 前置熔断」，淘汰原 `tools/post-execute` 改结果方案**：严格守住 `R-006` 不篡改工具结果的契约，同时让任何成功只读查错（`read`/`bizsim_state`）、写修或新一轮对话立即清零，保证不会死锁。
2. **异步路由注入 `preloadedSubagents` 而非强改 `buildProcessDetail()` 为 async**：保持所有离线 `bsim` CLI 与同步测试零破坏，同时让在线 Web Cockpit 消费 `ctx.sessionQuery.traceSession()` 统一语料。
3. **复用 `dsh-base` 原生 `goal-round-driver` 与 `dsh-repeat-tool-reminder`**：绝不自造轮数计数器或精确同参提醒器；以 keyless `AgentLoop` 测试先复现静态提示滞后作为触发 `T-012` 结案的硬证据。

## 验收标准

- `AC1`: 在 `tests/lib/host/` 新增 `host-reanchor-and-breaker.spec.ts` 在真实 Cordis `SystemPrompt` + `RuntimeContextProjection` + `ToolsService` 上先红后绿验证：① Lead 在 `bsim advance` 与压缩替换事件后自动收到最新 `<= 250 B` `[BizSim Case Anchor]` 且静态 `sections` 零变更、子代理收到 `''`；② 3 连策略拒绝或 4 连 bash `[exit code: 2]`（`isError: false`）触发 `BIZSIM_RETRY_CIRCUIT_BREAKER`，5 连 `read` 零误杀，且任意 `read`/`edit`/`turn/start`/`state.json` 变更后立刻清零放行。
- `AC2`: 更新 `packages/bizsim-pack/src/cockpit/process.ts` 与 `packages/bizsim-pack/src/cockpit/routes.ts` 使在线进程视图有界优先消费 `ctx.sessionQuery.traceSession()` 并在缺失/异常时干净降级，配套单元契约验证。
- `AC3`: 在 `probes/eval/cases/` 新增 2 条 `/compact` 断点切片，在 `tests/evidence/` 新增 `$0` `dsh-llm-replay` / `dsh-llm-mock-server` 故障恢复回归，在 `openspec/triggers.md` 结案 `T-012` 并更新 `docs/reference/spec-trace.md`；`pnpm build:pack && pnpm verify --strict-warnings && pnpm test:spec && pnpm test:evidence && pnpm test:client:whole && pnpm probe:eval -- --self-check` 全绿，经独立子代理复核后归档。

## Change map

- change_count: 1
- changes: dsh-native-reanchor-breaker-and-session-query
- carried_by: none
- why_this_many: 1 contract change (`platform/host-boundary` + `cockpit/projection`) delivering DSH-native prompt re-anchoring (`T-012`), non-mutating circuit breaker, and live Cockpit sessionQuery wiring
- not_split_because: Both prompt re-anchoring and circuit breaking share `src/index.ts` fiber lifecycle and `ctx.tools.guard()` wiring, while `T-012` resolution and Cockpit projection reuse the same host context boundaries
- landing_order: 3/4

## 落地关联

- change: `dsh-native-reanchor-breaker-and-session-query` (archived 2026-12-14)
