---
status: 已修
opened: 2026-11-12
severity: P1
fix: h0-bind-order
review: user
reviewed: 2026-11-13
reviewer: human:bowhead
review_note: User-directed closeout on 2026-11-13; live rerun case-alpine-robotics-de passed and the closeout suite was re-run.
---

# BUG-014: start skill 的 bsim session 在 fresh session 上必失败：缺 working-directory/change

## 症状

`start` skill 第 6 步在 H0 确认后按顺序执行：

```sh
bsim init --workspace <project> ...
bsim session <project>/runs/case-<slug> --id "$DSH_SESSION_ID"
```

在 fresh session 里（session cwd = project workspace，尚无任何
`working-directory/change`），第二条**必然失败**：

```text
bsim: session ... has no working-directory/change; it is not yet bound to .../runs/case-...
```

live 证据（2026-11-13，operator workspace）：

- 模型照技能执行 `bsim session` → 失败；
- 模型自己读 `trace.mjs`/`session-log.mjs` 后才找到原因；
- 它用 `working_directory` 工具把 cwd 设为 `runs/case-nordic-desk-dach`（产生
  `working-directory/change`），再用 `./bin/bsim session .` 才成功；
- 最后 case 变成 `framed`、`session_id` 有值——但这条恢复路径不在技能里。

更弱的模型照技能走会在建案后停在 `intake`（或重试/放弃），不会自己发现
`working_directory` 工具。

## 根因

[`attachSession`](../../packages/bizsim-pack/src/lib/trace.mjs#L49) 对**已有 session log**
要求 `summary.workingDirectory === run`；fresh session 只有 `session.cwd = workspace`，
没有 working-directory/change，于是 `bsim session` 拒绝。

[`start/SKILL.md`](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md) 第 6 步
在 `bsim init` 之后直接 `bsim session`，没有先切换 working directory；而客户端要等
`state.session_id` 才 bind，形成先有鸡还是先有蛋的两个绑定步骤。

## 复现

live 会话 `session-<redacted>`：

- seq 83/85：`bsim session` 失败，错误原文 `has no working-directory/change`；
- seq 113/115：模型调用 `working_directory` 工具 `cd` 到 case；
- seq 125：`./bin/bsim session .` 成功。

证据：`runtime/tmp/explore/live-h0-confirm/result.json`；session log 在
`runtime/harness-home/sessions/--private-tmp-bizsim-operator-project--/session-<redacted>/`。

## 本该红的检查

`tests/lib/run/run-settings.spec.mjs` 未校验 `start/SKILL.md` 在 `bsim session` 之前必须先切 `working_directory` 以产生 `working-directory/change`。

## 修好判据

- 永久回归: tests/lib/run/run-settings.spec.mjs :: the start skill sets the working directory before the bind

- `start` skill 第 6 步在建案后、`bsim session` 前，明确要求用 DSH 的
  `working_directory` 工具把 session cwd 设为 `<run>`（这会产生 trace gate 需要的
  `working-directory/change`），然后 `bsim session <run> --id ...` / `./bin/bsim session .`；
- 不需要模型读源码猜恢复路径；fresh session 按技能一次成功；
- 不改变 `attachSession` 的 proof 要求（trace/publish 仍要求 working directory）；
- 测试：start skill 文本包含「先切 working_directory 再 bsim session」的相邻约束；
- `pnpm test` / `verify:fast` 绿。

## 修复关联

fix change `h0-bind-order` (protected, D124): the `start` skill sets the session
working directory to the run before `bsim session`; the attach proof and client
bind are unchanged. Skill contract test passes; `pnpm test` 1098 pass / 0 fail,
`pnpm verify:fast` 15 gates PASS. Live rerun on 2026-11-13 passed: the model set
the working directory at seq 117/119 (`working-directory/change` at 119), then
`./bin/bsim session .` at seq 129 succeeded first try; case-alpine-robotics-de
reached framed with a session id. 来源：
[`2026-11-12-exploratory-run-settings`](../issues/2026-11-17-exploratory-tree-move.md)
X3 live。owner：`start` skill / H0 创建顺序。
