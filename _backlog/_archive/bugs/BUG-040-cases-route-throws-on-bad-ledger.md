---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-040: /bizsim/cases 遇到坏 ledger 直接 reject，整页 Cases 消失

## 症状

`POST /bizsim/cases` 对“state.json + RUN_RECORD.md 都在、但 ledger 读不了”的 run
会**直接 reject**，不返回 400/降级行：

```text
healthy:            {rejected:false, status:200}
decisions is dir:   {rejected:true, error:"EISDIR ... read"}
ledger EACCES:      {rejected:true, error:"EACCES ... decisions/DECISIONS.md"}
candidates/c/pev/c is a file: {rejected:true, error:"ENOTDIR ... scandir"}
```

DSH webserver 会把 rejected handler 兜成 **400 + 空 body**；客户端
`store.useCases` 对非 2xx 直接 `throw new Error('cases HTTP 400')`，于是整页 Cases
清空——一个坏 case 让所有 workspace 的案件消失，而不是只降级那一行。

## 根因

- `packages/bizsim-pack/src/cockpit/cases.mjs:52-54`：`pendingHitl(runDir, state)`
  没有像 `stateOf`/`readinessOf`/`readQuestionSafe` 那样包 try；
  `pendingHitl` 会走 `decisionRows` 的 `fs.readFileSync` 与 candidate lane 的
  `readdirSync`。
- `packages/bizsim-pack/src/cockpit/routes.mjs:136-157`：`casesRoute` 对
  `readCases(payload.paths)` 没有 try/catch。
- `packages/bizsim-pack/src/client/store.mjs:226-235`：非 2xx 直接抛，清空 rows。

## 复现

```sh
node runtime/tmp/explore/audit-server/02-cases-throw.mjs
```

脚本分别把 `decisions/DECISIONS.md` 变成目录、chmod 000、把
`candidates/cand-a/pev/c` 变成文件；输出如上。

## 本该红的检查

`tests/lib/cockpit/cockpit-cases.e2e.mjs:167` 的
`a run-shaped directory with a broken state is a legacy row, not a 500` 只覆盖
坏 `state.json`，没有覆盖坏 ledger/candidate lane；路由注释「a malformed request
is a 400, never a 500」也没有对应负例。

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-cases.e2e.mjs` ::
  `an unreadable ledger degrades one case, not the whole cases home`：坏 ledger 行
  带 error/`isRun:false`，同请求的其它 workspace 仍返回；handler 不 reject。
- `readCase` 按行包 try；`pendingHitl` 失败记 error 而不是抛；`casesRoute` 外层
  `try/catch` 返回 400 可读 body；客户端对 400 保留旧 rows/显示错误，而不是清空。
- `/bizsim/final` 的 `readFileSync`（FINAL 是目录）同属 read-route throw 类，建议
  同一 change 一并收紧。

## 修复关联

- 期望 `fix: direct`（cases 行级降级 + route catch；final 顺带）。
- oracle：`openspec/specs/cockpit/spec.md:199-219`（Cases home）、
  `routes.mjs:130-135`（400 not 500）、既有 broken-state 测试。
- 证据（2026-11-14，direct）: `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: an unreadable ledger degrades one case, not the whole cases home 先红后绿；`pnpm test` 全lane通过。
- 偏差（2026-11-14）：`casesRoute` 外壳 `try/catch` 未保留——`readCase`/`readWorkspace`
  已对坏 state、坏 ledger、坏 candidate lane 全量降级，防御 catch 不可达且会抬高
  每文件 coverage 账本；malformed payload 仍是 400。final 的读守卫保留并有负例。
