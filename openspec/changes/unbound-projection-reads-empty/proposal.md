# Proposal: unbound-projection-reads-empty

## Why

`/bizsim/projection` 把"会话还没有绑定 run"这一稳态当 404 `no-run` 回给 Cockpit 的 2 秒轮询，而 `observeRouteErrors` 对每一次 ≥400 的路由响应都记一条 `bizsim:cockpit` warn：2026-11-28 至 11-30 的两 天里 `bizsim-host.jsonl` 被写了 513 条 404 `no-run` warn（其中 511 条来自同一场评估），淹没了 `probe:trajectory` 与事后取证所依赖的账本。契约 `openspec/specs/cockpit/projection/spec.md` 明文要求 "Unbound sessions SHALL read as empty (never an error and never projecting an unrelated single run)"——服务端从未按契约回答过：空态一直是客户端 `helpers.mjs` 把 404 反推成 `{kind:'no-case'}` 补出来的。源卡：`_backlog/bugs/BUG-329-projection-unbound-session-404-poll.md`。

## 可观察断言

- 入口: Cockpit 右栏每 2 秒轮询的 `/bizsim/projection`（真实 Web 会话）；以及无 query 直接 GET 该路由（复核实测 404 + `{"error":"no run bound to this session","code":"no-run"}`）。
- 看到: 未绑定会话读到 `200` + 空投影体 `{code:'no-run', run:null}`；宿主日志不再出现该稳态的 `bizsim:cockpit` warn；客户端把空体渲染成既有"没有案子"空态，会话被动缓存保持 miss。
- 反例: 把 `projectionRoute` 的 `if (!run)` 改回 404 → `tests/lib/cockpit/routes-adversarial.spec.mjs :: an unbound session reads a 200 empty projection and writes no warn` 红（expected 200, actual 404）。

## What Changes

- `packages/bizsim-pack/src/cockpit/routes.mjs`：`projectionRoute` 对 `!run` 回 `200` + `{code:'no-run', run:null}`（空投影；稳态不再记 warn）。
- `packages/bizsim-pack/src/client/helpers.mjs`：`projectionState` 在 ready 分支前识别 200 空体（`data.code==='no-run'`）→ `{kind:'no-case'}`；保留对旧宿主 404 failure 的既有兜底。
- `packages/bizsim-pack/src/client/store.mjs`：session 键收到 200 空体时 passive 缓存记 `{data:null, noCase:true}`（与 404 路径一致）。
- `packages/bizsim-pack/src/client/surfaces/brief.mjs`：auto-bind 触发判据从 `view.failure.code==='no-run'` 推广为 `projectionState(view).kind==='no-case'`，effect 依赖含每轮变化的 `view.failure`/`view.data`，两种宿主回答下都保持"每轮轮询可重试 bind"。
- 测试：routes-adversarial 新增永久回归；cockpit-client 新增 200 空体分类 + passive miss 用例；cockpit-first-screen 的 bind-retry 结构钉同步更新；迁移三处钉住 404 的既有断言（cockpit.e2e、cockpit-cases.e2e 改断 200；host-trace-log 改用 `not-a-run` 触发 4xx 日志证明）。
- 明确不做：不改 `POLL_MS`；不改 `/bizsim/final` 的 on-demand 404；不动 `not-a-run` / `run-set-as-workspace` 拒绝路径及其日志；不删客户端 `no-run` 兜底；不改 spec（conforms-to 既有 requirement）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: conforms to `cockpit/projection::Single host projection store stays read-only and race-safe`（该 requirement 已明文要求 unbound 读空；skip_specs，无 delta）

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/client/client.js`（重建产物）, `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-first-screen.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-329-projection-unbound-session-404-poll.md`
- Compatibility: 已绑定会话的投影字节/字段不变；旧宿主 404 路径的客户端兜底保留（新客户端 × 旧宿主）；唯一可见变化是未绑定会话的回答从 404 变为 200 空体。
- Acceptance: 新用例先红后绿；`pnpm backlog:prove-red BUG-329-projection-unbound-session-404-poll` 红→绿；`pnpm verify` + `pnpm test` 绿。

## Decomposition

- source_issue: `BUG-329-projection-unbound-session-404-poll`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — unbound sessions read as empty; 1 card, one landing
- not_split_because: 路由回答、客户端识别、passive 缓存与 auto-bind 是同一条契约事务；拆开会出现"服务端已 200、客户端按 ready 渲染空数据"的中间态崩溃
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: protocol
- bounded question: 未绑定会话的投影读应以什么形态回答——稳态空读（200 空体）还是资源不存在（404）？
- adjacent contracts: `observeRouteErrors` 的 4xx 日志策略（不放宽，真错误仍记 warn）；`not-a-run` / `run-set-as-workspace` 拒绝（不变）；客户端 `projectionState` 空态分类与 brief auto-bind 重试节奏
- evidence seam: `tests/lib/cockpit/routes-adversarial.spec.mjs`
- not in scope: `POLL_MS` 轮询周期、`/bizsim/final` 路由、其余 4xx 面、宿主日志策略本身
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.mjs`
- discovery entry: BUG-329 卡 → fix change；Cockpit 右栏 2s 轮询 `/bizsim/projection`
- earliest capture layer: `pnpm test:spec` 的 routes-adversarial（spec 车道，in-process 注册路由直调）
