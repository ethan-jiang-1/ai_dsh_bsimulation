---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: gate-scope-structure
---

# BUG-100: a Delivery Record may omit a modified release gate or release act

## 症状

[checks/gates/openspec.mjs](../../checks/gates/openspec.mjs) 的 `impactReconciliationErrors` 要求
修改过的 “core” 文件必须出现在 change 的 `Delivery Record.影响面` 里；否则红
（`omits modified core file`）。当前 core 集合是 `CHARTER.md`、`packages/bizsim-pack/src/`、
`checks/gates/`、`tools/openspec/`、`tools/backlog/`、`checks/mutants/`，**不含**
`checks/release/` 和 `tools/release/`。所以一个同时修改 `tools/dev/env.sh` 与
`checks/release/artifact.mjs`（release gate 的 predicate）的 change，只声明 `tools/dev/env.sh`
就能通过；`tools/release/export-dist.mjs`（写 artifact record 的 act）同样通过。

## 根因

`isCoreImpactFile` / `isAllowedCoreDirPrefix` 是手写路径集合；2026-11-16 的 `054833c` 把
`checks/openspec|backlog` 改成 `tools/openspec|backlog`，但 `checks/release/` 拆分后没有进入
core，`tools/release/` 也没有。owner：`checks/gates/openspec.mjs`。boundary：`checks/gates/`、
`tools/backlog/`、`tools/openspec/`、`checks/mutants/`、`packages/bizsim-pack/src/` 的现有行为
不变；release gate/act 应和它们同级。证伪：省略 `checks/release/artifact.mjs` 时
`impactReconciliationErrors` 返回错误，这个观察就不成立。

## 复现

纯函数，不需要改树：

```sh
node --input-type=module -e "
import { impactReconciliationErrors } from './checks/gates/openspec.mjs';
const tasks = '## Delivery Record\n- 外部行为: x\n- 影响面: \`tools/dev/env.sh\`\n- 验收面: x\n- 证据等级: deterministic test\n- 实际跑了什么: x\n- 未执行的检查: none\n';
for (const file of ['checks/gates/surface.mjs','checks/release/artifact.mjs','tools/release/export-dist.mjs']) {
  console.log(file, impactReconciliationErrors(tasks, ['tools/dev/env.sh', file], { force: true }));
}
"
```

Observed：`checks/gates/surface.mjs` → `omits modified core file`；
`checks/release/artifact.mjs` 和 `tools/release/export-dist.mjs` → `[]`（漏报）。
Expected：三者都应红，或 core 集合明确 documented 排除 release。

## 本该红的检查

`openspec` 的 `Delivery Record.影响面` 双向对账。release gate/act 与 `checks/gates/`、
`tools/backlog/` 是同一类“改了会影响裁决/交付记录”的文件，不能只在 release 卡里靠人记。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-099（a gate's scope is the class, not a list that can omit a member）
- 同组: BUG-099（primary）, BUG-102

## 修好判据

- 永久回归: `tests/checks/gates/openspec-flow.test.mjs` :: `a Delivery Record must name a modified release gate or release act`
  同时保持 `checks/gates/`、`tools/backlog/`、`tools/openspec/`、`checks/mutants/` 的
  `omits modified core file` 行为；`_backlog`/`openspec/changes`/`runtime` 仍不在 core 里。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/openspec.mjs`。同类位置：`checks/release/` 的
`artifact.mjs`、`install.mjs`、`profile-smoke.mjs` 等 verdict；`tools/release/` 的
`export-dist.mjs`、`dist-refresh.mjs` 等 act。是否把 `checks/test`/`checks/verify` 也纳入，
由修复者按“core = 会改变 gate/交付记录的文件”决定，并写进注释。
