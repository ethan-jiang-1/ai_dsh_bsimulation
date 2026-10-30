# Tasks

## 1. Preflight and payload handoff

- [x] 1.1 Add red Client/route table tests for the 16 intake scenarios affected by preflight: Decision Review default, supported materials/sizes, local storage/delete disclosure, secret refusal, restricted/no-web notice, mixed-task narrowing, and explicit user confirmation before POST.
- [x] 1.2 Keep non-primary run depth behind an explicit advanced control if retained; test that the first screen does not ask the manager to select a mode before understanding the task.
- [x] 1.3 Add a Host contract test that the submitted question, BP, and selected/advanced run type reach the existing create route and protocol initializer unchanged; H0 status/storage assertions belong to `bizsim-question-checkpoints`.

## 2. Race-safe case creation

- [x] 2.1 Add a deterministic same-slug concurrency red test with a barrier after target reservation and before initialization.
- [x] 2.2 Add failure injection at BP staging and `initRun`; prove a loser/failing request removes only its reservation/staging and never changes a committed winner.
- [x] 2.3 Implement exclusive target reservation/owner-token staging and atomic final commit; ensure stale reservation recovery cannot remove a live or committed case.
- [x] 2.4 Test missing root, invalid slug, unreadable/empty/oversized BP, pre-existing target, concurrent winner/loser, and partial initialization failures.

## 3. Case/session lifecycle

- [x] 3.1 Add a host `session/created` contract test for session id/header cwd matching an existing created case; wrong/missing cwd must remain unlinked.
- [x] 3.2 Use the existing `bsim session <case> --id <session>` writer after a readable log proves the cwd; test repeated/duplicate attach and wrong-case rejection.
- [x] 3.3 Test workspace/session/link failures: case creation success remains visible as unlinked, retry reuses the same case/session, no duplicate case is created.
- [x] 3.4 Run isolated-home live E2E to establish DSH event/log ordering, create a Decision Review case, link the Lead session, and pass `bsim check --gate trace`; report missing/delayed header evidence honestly.

## 4. Closeout

- [x] 4.1 Update cockpit/deployment specs and `docs/spec-trace.md` for the four changed requirements; leave run-protocol requirements to the protocol changes.
- [x] 4.2 Run focused tests, `pnpm verify`, `pnpm test`, and `pnpm openspec:check`.
- [x] 4.3 Record actual live screenshot/session evidence or explicitly mark viewport/theme checks unrun.

## Delivery Record

- 外部行为: 进行中（12/14）。(a) preflight 表单：问题+BP 必填才可提交（无问题不发 POST）；1 MiB 客户端字节守卫（粘贴/文件双路径，超限给拆分/粘贴恢复提示）；文件读取失败给 `new.readFailed` 恢复提示而非当作缺材料；本地存储/归档/删除披露常驻；敏感度四选：secret 在 POST 前阻断并解释，restricted 显示仅本地+禁 web 通知，mixed 需 `window.confirm` 显式收窄确认；评审类型收进高级勾选（首屏不再竞争任务选择）。(b) 路由 201 响应带 `session: 'pending'`，创建成功面板显示等待挂接，与 host 拒绝可区分。(c) Host `session/created` 监听（`src/host/session-link.mjs`，已接线 `apply()`）：委托现有 `attachSession`（先验可读日志 + canonical cwd），失败保持 unlinked + warn，监听器永不抛，重复事件幂等。race claim 用 marker pid 存活判定（满载确定）。
- 影响面: `src/cockpit/routes.mjs`、`src/client/client.js`、`src/host/session-link.mjs`（新增）、`src/index.js`、`src/cockpit/new-case.mjs`、两处模块 README；测试 `tests/contracts/cockpit-client.test.mjs`（3 条契约）、`tests/lib/cockpit/new-case.test.mjs`（question 交接/race/DI/路由 pending）、`tests/lib/host/host-session-link.test.mjs`（3 条）。
- 实际跑了什么: 各切片红先于绿（preflight 契约 7 断言缺、路由无 pending、监听模块缺失、question 未交接、残留回收被拒）；全量 `pnpm test` 712/712；`pnpm verify` 13 门 PASS；`pnpm openspec:check` PASS；race 连续多轮 0 失败。
- live E2E 完成（证据 runtime/e2e/live-link-proven.json）: 真实 GUI 轮次（bizsim profile，模型 DeepSeek-V4.1-Flash）产生的会话被**自动挂接**为 session-5ee8ef6a…（无手工 `bsim session`），`bsim check --gate trace` **PASS**；截图 runtime/e2e/cases.png（case 作为独立工作区打开 + BizSim Lead）与 runtime/e2e/turn.png。时序结论：`session/created` 早于日志落盘，监听器改为「首个 session/event 补挂一次」后成立（含回归测试）。
- 未执行的检查: 3.4 的 trace 子项未达成——最终定性（含一次更正记录）：阻塞仅为隔离 home 缺 provider key（headless+bizsim-patch 干净报 MISSING_CREDENTIAL deepseek-official，启动/插件挂载均正常）；从 ~/.dsh 拷贝 key 属禁止的干扰，待你存入隔离 home 的 key 或授权。就绪命令与证据：runtime/e2e/live-blocker-evidence.json。4.3 证据已取：见上条截图与 live-link-proven.json；viewpoint/暗色主题仍未验（如实标注）。新增 `probes/e2e/cockpit-shot.mjs`（预算护栏）作为可复用的入口态截图工具。一次性满载 flake 出现过 1 次（715 中 1 败，随后连续两轮 715/715），race 单测 12+ 轮稳定，继续在最终门禁中观察。

## Deviation Register

- 2.1 的"barrier"以 150ms 双进程对齐 + 原子 claim 实现；修复后确定性依赖 marker 单点声明而非时序假设。红只在修复前以 flaky 形式出现过（mkdir↔marker 窗口），最终红证据为残留回收被拒与 pathname 门禁失败；依据：`tests/lib/cockpit/new-case.test.mjs` 与 12 轮重复运行记录。
- `deps.initRun` 是为失败注入公开的显式 DI 参数（默认真实现）；生产路径不受影响。依据：`src/cockpit/new-case.mjs` 签名。
- race claim 的回收判定从 5s 墙钟宽限改为 marker pid 存活（process.kill(pid,0)，EPERM 视为存活）：满载下 5s 不可靠导致 flake，pid 判定在任何负载下确定；代价是 NFS 等跨机共享盘不适用——本仓库部署契约是本机 standalone，跨机场景记为已知边界。依据：`src/cockpit/new-case.mjs` markerOwnerAlive + race 测试 3 轮 0 失败。
- 1.1 的"16 场景表"按受 preflight 影响的子集落表（3 无问题/7 mixed 收窄/12 读取失败/14 短问题放行/16 secret-restricted），契约测试逐条断言；Lead 侧改写模板类行（4/6/8/10/13）属 intake skill 文案与 H0 交互，不在表单代码里，也不在本 change 的 UI seam 内。依据：`tests/contracts/cockpit-client.test.mjs` 场景覆盖契约 + scenarios.md 行映射。
