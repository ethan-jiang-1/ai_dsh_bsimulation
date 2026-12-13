---
status: 修就绪
opened: 2026-12-14
severity: P0
fix: governed-write-and-audit-authority
family: governed-write-authority
---

# BUG-752: Shell fence decides on literal names, so a glob writes the human-owned ANSWERS.json

## 症状

`tools/pre-execute` 对 `human/ANSWERS.json` 的写入在字面路径下会拒绝（`BIZSIM_HITL_SHELL_WRITE_DENIED`），但同一文件用 shell glob 拼写时放行并真实写入：

~~~sh
# 通过真实 apply(ctx) 的 pre-execute：
bash({command: "printf '{\"schema\":1,\"operatorSupplied\":true,\"answers\":{\"h1-frame\":{\"selected\":[\"forged\"],\"custom\":\"\"}}}' > hum*/ANSWERS.jso?"})
# -> ALLOW；执行后 human/ANSWERS.json 变为伪造内容
bash({command: "rm -f ./*/ANSWERS.jso?"})   # -> ALLOW；执行后文件被删除
~~~

同一机制可用于 `dec*/DECISIONS.m?` 和 `res*/plan.jso?`：先 `bsim research plan` 建文件，再 glob 覆盖为 `status: approved` + 账本行，即可让 `web_fetch` 从 `BIZSIM_WEB_PLAN_ABSENT` 变为放行。契约：`openspec/changes/archive/2026-12-14-host-write-egress-fence-coverage/proposal.md` 要求「an unenumerated writer fails closed instead of open」，`R-023` 拒绝代理写 `human/ANSWERS.json`。

## 根因

`mentionsProtectedPath`（`packages/bizsim-pack/src/hitl/egress.ts`）只做字面正则匹配（`answers.json`、`human/`、`decisions/`、`bin/` 等）。`statementTouchesProtected` 先问「是否提及」再进入 fail-closed 的 writer 分类器；glob（`hum*/ANSWERS.jso?`、`./*/ANSWERS.jso?`、`$D/$F`、`{hum}an/...`）不匹配任何字面 token，分类器根本不被调用。写工具半边仍然正确（同一目标 `write` 工具被拒）。边界：只读的 `cat human/ANSWERS.json` 必须继续允许；字面写的 deny 必须保持。

## 复现

~~~sh
node --import tsx/esm runtime/explore/fence-explorer/probe8-host-glob.ts
# pre-execute(write human/ANSWERS.json) -> DENY
# pre-execute(bash rm human/ANSWERS.json) -> DENY
# pre-execute(bash printf ... > hum*/ANSWERS.jso?) -> ALLOW (next())
# after the allowed command: 伪造内容已落盘
node --import tsx/esm runtime/explore/fence-explorer/probe2-glob.ts
# decision(...) = ALLOW；exec ok；erase = ALLOW；after erase: DELETED
~~~

## 本该红的检查

gate-space：fence 的「名称提及」谓词没有 glob/变量展开面；写工具半边的用例覆盖了字面路径，但 shell 半边的负例只覆盖字面拼写。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-760（FINAL 的产物 kind）、BUG-766（列表布局）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `the shell fence refuses a glob that expands to a protected file`
- 边界: `cat human/ANSWERS.json`、`bsim research plan` 等允许形态不变；字面 deny 不变。

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`（`mentionsProtectedPath`/`shellCommandTouchesProtected`/`shellMutationOf`）、`packages/bizsim-pack/src/lib/shell.ts`、`tests/hitl/egress.spec.ts`。
