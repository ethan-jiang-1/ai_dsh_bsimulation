# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 `tests/lib/cockpit/routes-adversarial.spec.mjs`：新增 "an unbound session reads a 200 empty projection and writes no warn"（无 query + unknown-session 两种形态、无 warn、bound/not-a-run 边界）——实现前必红（expected 200, actual 404）。
- [x] 1.2 `tests/contracts/cockpit-client.spec.mjs`：新增 "a 200 empty projection reads as no-case and the session stays a passive miss"（旧宿主 404 兜底保留为对照）——实现前必红（旧 bundle 把空体归 ready / passive 缓存不 miss）。
- [x] 1.3 迁移钉住 404 的既有断言：`cockpit.e2e` / `cockpit-cases.e2e` 改断 200 空体；`host-trace-log.spec` 改用 `not-a-run` 触发 4xx 日志证明；`cockpit-first-screen` 的 bind-retry 结构钉同步到新 deps。

## 2. 实现

- [x] 2.1 `packages/bizsim-pack/src/cockpit/routes.mjs`：`projectionRoute` 对 `!run` 回 `200` + `{code:'no-run', run:null}`（稳态不记 warn）。
- [x] 2.2 `packages/bizsim-pack/src/client/`：`helpers.mjs` `projectionState` 在 ready 前识别空体；`store.mjs` passive 缓存 miss；`surfaces/brief.mjs` auto-bind 判据改 `no-case` 且 deps 含每轮变化的 `view.failure`/`view.data` 保重试；`pnpm build:client` 重建 bundle。
- [x] 2.3 `pnpm test:census` 记录两条新用例。

## 3. 卡与本变更过门

- [x] 3.1 BUG-329 卡：根因定稿（去"暂定"）、修好判据落真实 test、`## 红绿证据` + 反向补丁、`## 修复关联`；`pnpm backlog:prove-red BUG-329-projection-unbound-session-404-poll` 红→绿。
- [x] 3.2 本 `tasks.md` Delivery Record 三字段 + 影响面与 git diff 对账；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: 修复前实打 `http://127.0.0.1:3132/bizsim/projection`（无 query）→ `HTTP/1.1 404` + `{"error":"no run bound to this session","code":"no-run"}`（记录在卡 `## 复现` 第 5 条）；修复后同一路由以 in-process 注册直调断言 200 空体（运行中的宿主进程仍加载旧代码，重启后生效）。
- [x] 4.2 Falsifier: 反向补丁把 `if (!run)` 改回 404 → 永久回归红（`pnpm backlog:prove-red` RED）；恢复 → 绿（GREEN）。

## Delivery Record

- 失败类: HTTP 契约形态（稳态空读被当 4xx + 日志观察层把一切 4xx 记 warn）＋ 客户端空态分类（对 200 空体缺识别）
- 选层理由: 路由行为是 in-process 可确定性调用的纯契约面（`registerCockpitRoutes` 直调 fake ctx/res），spec 车道即可红绿；更低一层（读源码）看不到 HTTP 语义，更高一层（真实宿主/浏览器）对这条契约没有额外可见性，只付 spawn 成本
- 台阶: 2（行为 spec：路由 + 客户端状态机的 in-process 契约）
- 外部行为: 未绑定会话的 `/bizsim/projection` 读到 `200` + `{code:'no-run', run:null}`；该稳态不再写 `bizsim:cockpit` warn；客户端照常渲染"没有案子"空态、passive 会话缓存保持 miss、brief auto-bind 每轮可重试；已绑定会话投影、`not-a-run`/`run-set-as-workspace` 拒绝与 `/bizsim/final` 均不变
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/client/client.js`, `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-first-screen.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-329-projection-unbound-session-404-poll.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 实现前红——`node --import ./checks/test/preload.mjs --test --test-name-pattern <新用例>` 于 4 个套件各红 1 条（见 先红检查）；实现后绿——同 4 套件全绿、`pnpm test:spec`（101 files）、`pnpm test:e2e`、`pnpm test`（222 files/1977 cases，仅 `tests/checks/release/` 两条 release 镜像用例因 artifact 未重切红）、`pnpm test:census`；`pnpm export-dist` 重切 artifact 后 `pnpm verify` 与该两条镜像用例全绿；`pnpm backlog:prove-red BUG-329-projection-unbound-session-404-poll` RED→GREEN
- 证据坐标: `tests/lib/cockpit/routes-adversarial.spec.mjs :: an unbound session reads a 200 empty projection and writes no warn`；`tests/contracts/cockpit-client.spec.mjs :: a 200 empty projection reads as no-case and the session stays a passive miss`；BUG-329 卡 `## 红绿证据`
- 先红检查: 实现前 `not ok 1 - an unbound session reads a 200 empty projection and writes no warn`（expected 200 / actual 404）；`not ok 1 - a 200 empty projection reads as no-case and the session stays a passive miss`；`not ok - session-scoped projection reads an empty 200 no-run projection for an unbound session in a single-run workspace`；`not ok 1 - a read route distinguishes no case from a path that is not a run`
- 未执行的检查: entry 车道仅含 tarball 安装（`pnpm verify` 的 `pack-install` 门覆盖，未单列）；真实浏览器 `dsh-page`/`dom-replay` 按需车道未跑——本契约面（路由响应形态）在浏览器层无额外可见性

## Deviation Register

- none: 范围与卡一致；`host-trace-log.spec` 的 4xx 触发从 no-run 迁到 not-a-run 是同一证明面（4xx 记日志）的载体更换，不是范围变化
