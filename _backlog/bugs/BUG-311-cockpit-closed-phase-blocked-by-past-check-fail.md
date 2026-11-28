---
status: 调查中
opened: 2026-11-28
severity: P1
fix: none
---

# BUG-311: Cockpit Process 视图将已关闭并发布的案例误标为 closed 阶段 blocked/gate 异常

## 症状

在 2026-11-28 实跑的真实案例 `~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion` 中，案例已经正常走到终态并发布：
- `state.json` 为 `"phase": "closed"`、`"status": "accepted_working_view"`、`"revision": 11`。
- `logs/checks.md` 最后三行（L20–22）依次为：
  - `2026-11-28T07:10:57.298Z | advance:reviewed | PASS | gates authorize+structure+brief+assessment+scenario+panel+pev PASS`
  - `2026-11-28T07:22:36.237Z | advance:closed | PASS | gates authorize+structure+brief+record+final+review+panel+pev PASS`
  - `2026-11-28T07:22:40.794Z | publish | PASS | FINAL presented: deliverables/FINAL.md (session log)`

然而实测访问运行中的 Cockpit Process API：
`GET http://127.0.0.1:3132/bizsim/projection?run=~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion&detail=process`
返回的 `phases` 中 `closed` 阶段状态严重失真：
- `id: "closed"`, `state: "current"`, `stage: "blocked"`, `summary: { "key": "closedDelivered" }`, `exception: { "key": "gate" }`
- `gates`: `[{ "gate": "check:brief", "attempts": 1, "fails": 1, "last": "FAIL", "at": "2026-11-28T07:10:37.286Z" }, { "gate": "advance:closed", "attempts": 1, "fails": 0, "last": "PASS", "at": "2026-11-28T07:22:36.237Z" }, { "gate": "publish", "attempts": 1, "fails": 0, "last": "PASS", "at": "2026-11-28T07:22:40.794Z" }]`

同时，`simulated` 阶段显示 `stage: "rework"`（`check:scenario` 曾失败 1 次），`reviewed` 阶段也显示 `stage: "rework"`（`check:panel`、`check:pev` 曾失败）。虽然已经修复并通过了 `advance:reviewed`（含 `scenario`/`panel`/`pev`/`brief`）和 `advance:closed`（含 `brief`/`final`/`record`），UI 上已发布的案例 `closed` 阶段却仍然亮红牌报错 `blocked` / `gate` 异常。

## 根因

触发条件：任意案例在起草或修复过程中跑过一次 `bsim check --gate <g>` 并失败（向 `logs/checks.md` 写入 `check:<g> | FAIL`），随后修复问题并直接通过 `bsim advance --to <phase>` 及 `bsim publish` 完成交付。

机制由三个模块共同耦合导致：
1. `packages/bizsim-pack/scripts/bsim/commands/check.mjs`（`check.run`）：当 `bsim check --gate <g>` 失败时会向 `logs/checks.md` 追加一条 `check:<g> | FAIL`；但当后续再跑 `bsim check --gate <g>` **通过**时，刻意不写 `PASS` 记录（注释解释“pass adds nothing that advance will not re-evaluate”）。
2. `packages/bizsim-pack/src/cockpit/process.mjs`（`aggregateGates`、`phaseStates`、`stageOf`、`exceptionOf`）：
   - `aggregateGates` 仅按精确字符串 `row.gate` 聚合，因此 `check:brief` 的 `last` 永远停留在历史上的 `"FAIL"`，不会被后续包含该门禁的 `advance:reviewed PASS` 或 `advance:closed PASS` 覆盖/清零。
   - `phaseStates` 对 `state.phase === 'closed'` 仍给出 `state: 'current'`（而不是在 `accepted_working_view` 时完成），随后 `stageOf` 只要看到 `current` 阶段的任意一个关联 gate 的 `last` 匹配 `/FAIL/i`，就无条件把整阶段判为 `'blocked'`，进而 `exceptionOf` 返回 `{ key: 'gate' }`。
3. `packages/bizsim-pack/src/lib/check.mjs`（`PHASE_LOG_GATES`）：把 `check:brief` 仅归属到 `closed` 阶段，而实际上 `PHASE_GATES.reviewed` 已经要求 `brief`（本案中 `check:brief` 失败发生于 `07:10:37Z`，早于 `advance:reviewed` 的 `07:10:57Z`）。

边界条件：
- 若当前 `state.status === 'blocked'`、或候选路线重试耗尽（`exhausted`）、或最新一条 `advance:<phase>` 本身为 `FAIL`、或存在晚于最近一次对应 `advance:<phase> PASS` 的未解决 `check:<g> FAIL`，`stage` 必须继续保持 `'blocked'` 且保留 `exception`。
- 历史上确实发生过失败的重试次数（`fails > 0`）仍可保留用于审计/统计，不应抹除历史失败事实，但不能让已由后续 `advance:<phase> PASS` + `publish PASS` 越过的旧 `check:<g> FAIL` 把终态 `closed` 判成 `blocked`。

## 复现

1. 构造最小 v11 测试案例目录，使其 `state.json` 为 `phase: "closed"`, `status: "accepted_working_view"`，`logs/checks.md` 按时间顺序包含：
   - `2026-11-28T07:10:37.286Z | check:brief | FAIL | ASSESSMENT.md has no marked decision-brief region`
   - `2026-11-28T07:10:57.298Z | advance:reviewed | PASS | gates authorize+structure+brief+assessment+scenario+panel+pev PASS`
   - `2026-11-28T07:22:36.237Z | advance:closed | PASS | gates authorize+structure+brief+record+final+review+panel+pev PASS`
   - `2026-11-28T07:22:40.794Z | publish | PASS | FINAL presented: deliverables/FINAL.md (session log)`
2. 调用 `buildProcessDetail(runDir, readState(runDir))`（来自 `packages/bizsim-pack/src/cockpit/process.mjs`）或访问 `GET /bizsim/projection?run=<runDir>&detail=process`。
3. 观察返回的 `phases` 中 `id === 'closed'` 的项：`stage === 'blocked'` 且 `exception` 为 `{ key: 'gate' }`。

## 本该红的检查

执行面与断言面：现有 `process` 投影测试未覆盖“先 `bsim check --gate brief` 失败、修复后直接 `advance --to reviewed` / `advance --to closed` / `publish` 成功”的真实产品日志序列（多半使用手造的全 PASS `checks.md` 或停留在报错瞬间的夹具）。

## 修复编组

- 编组: solo
- 共同契约: 单个 Cockpit Process 阶段状态推导契约（`process.mjs` + `check.mjs` + `commands/check.mjs` 之间关于 `logs/checks.md` 与 `PHASE_LOG_GATES` 的语义对齐）

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `closed published run with earlier check:brief FAIL does not render blocked`（暂定标题，落地时补充至该测试文件）
- 必须保持绿色的边界：当 `state.status === 'blocked'`、或最新 `advance:<phase>` 失败、或 `check:<gate>` 失败发生在最近一次 `advance` 之后且尚未修复时，Process 视图仍显示 `blocked`；已修复并由后续 `advance:closed PASS` + `publish PASS` 覆盖的 `closed` 阶段不再显示 `blocked` / `{ key: 'gate' }`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 待修核心路径：`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/lib/check.mjs`、`packages/bizsim-pack/scripts/bsim/commands/check.mjs`。
- 实跑证据来源：`~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/logs/checks.md` 与 `state.json`。
