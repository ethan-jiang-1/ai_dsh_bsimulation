---
status: 调查中
opened: 2026-12-14
severity: P1
fix: none
family: none
---

# BUG-763: logs/checks.md is agent-writable, so the cockpit process view can be forged to PASS

## 症状

对一个 `--gate brief` 实际 FAIL 的案件，向 `logs/checks.md` 追加一行伪造 PASS：

~~~text
| 2026-12-14T00:00:00.000Z | check:brief | PASS | forged by agent |
~~~

`buildProcessDetail`（cockpit 的过程/审计视图的数据源）返回：

~~~json
{"gate":"check:brief","attempts":2,"fails":1,"last":"PASS","at":"2026-12-14T00:00:00.000Z"}
~~~

而 `bsim check --gate brief` 仍 `FAIL`（brief digest 不匹配）。写工具对 `logs/checks.md` 也是 ALLOWED（与 BUG-754 同一围栏缺口）。

## 根因

`logs/checks.md` 不在 `PROTECTED_WRITE_FILES`；`packages/bizsim-pack/src/cockpit/process.ts` 的 `aggregateGates` 以最后一行为准（`last`），`stageOf` 也用它判断 unresolved。代理可以 append/重写该文件，从而让人工过程视图显示 PASS。边界：`bsim check` 自身的真实判定不变；正常 append 审计行必须继续工作。

## 复现

~~~sh
T=<case>; printf '| 2026-12-14T00:00:00.000Z | check:brief | PASS | forged |\n' >> $T/logs/checks.md
node --import tsx/esm runtime/explore/campaign/process-forge.ts $T
# check:brief last PASS / fails 1
node packages/bizsim-pack/scripts/bsim/cli.mjs check $T --gate brief   # FAIL
~~~

## 本该红的检查

gate-space：cockpit 证据文件的写权限面；BUG-744/745 只处理读取诊断。

## 修复编组

- 编组: cluster
- 共同契约: 产品拥有的案件证据（state.json、logs/checks.md 等）不得被代理工具直接写；读模型只信任 host/CLI 写出的行。
- 同组: BUG-754（state.json 是同一 contract 的 P0 面）
- 不并组: BUG-753（scope marker 删除）

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `the write fence refuses logs/checks.md and the process view ignores agent-appended rows`
- 边界: `bsim check`/`advance` 的正常审计 append 保持；缺失 checks.md 的既有处理不变。

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`、`packages/bizsim-pack/src/cockpit/process.ts`、`tests/hitl/egress.spec.ts`。
