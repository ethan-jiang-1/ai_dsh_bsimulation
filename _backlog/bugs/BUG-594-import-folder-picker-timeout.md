---
status: 修就绪
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-594: 导入资料文件夹：10 秒超时把人正常选目录误报为「不支持目录选择器」并丢弃结果

## 症状

在隔离 dev GUI（Web，macOS，built CLI）的空白 Lead 会话里点「导入资料文件夹」：

- 期望：DSH 原生目录对话框保持打开，用户选多久都可以；选中目录后走
  `POST /bizsim/intake/import`，插入 `manifestRel`（[cockpit/ui spec](../../openspec/specs/cockpit/ui/spec.md)
  的 “Folder import action copies external folder into workspace inbox…”）。
- 实际：约 10 秒后界面翻成「当前环境暂不支持目录选择器，可将单份计划书直接拖入输入框。」，
  而对话框仍在等待；用户随后选中目录也不会导入。
- 契约还要求 Cases 空态从“stalled empty-state folder pickers”中干净恢复
  （同名 spec 的 “Cases hub lists…”）：恢复不能把“人还在选”说成“环境不支持”。

## 根因

`importFolderForSession`（`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`）
把 `pickDirectoryFromHost` 放进 `createLatestAction().run(..., { timeoutMs: 10000 })`：
这个 10 秒预算被当成“数据请求”的预算，实际却是一段**人工模态对话框**的时间。

机制：
- 10 秒到点 → `createLatestAction` reject `{ code: 'timeout' }` 并 bump generation；
- `importFolderForSession` 的 catch 把 `timeout` 和 `no-picker` 归为同一桶
  （`code = (err.code === 'no-picker' || err.code === 'timeout') ? 'no-picker' : 'network'`），
  于是健康的慢选择器被报成“环境不支持”；
- 选择器之后返回的目录落在已 bump 的 generation 上，被 `stale` 丢弃，导入永远不执行。

`Cases` 的 `pickProject` 同形：默认 10 秒，`timeout` 被映射成
`cases.pickUnavailable`（`cases.mjs`）。

Boundary：真正缺失/不可用的选择器（`no-picker`）、用户取消（`null`）、选择器 rejection
必须保持现有提示；导入阶段耗时不受这个计时器约束（已有测试）。

## 复现

真实入口：dev GUI 的 `导入资料文件夹`，用一个“慢但成功”的宿主选择器，不弹 OS 对话框：

```sh
mkdir -p runtime/picker-shim
printf '#!/bin/sh\nsleep 12\nprintf "%%s\\n" "/tmp/bsim-picker-fixture"\n' > runtime/picker-shim/osascript
chmod +x runtime/picker-shim/osascript
PATH="$PWD/runtime/picker-shim:$PATH" bash tools/dev/gui.sh --json
```

打开打印的 URL，点「导入资料文件夹」：

- ~0.8s：`正在选择目录…`
- ~10s：`当前环境暂不支持目录选择器…`（同时宿主选择器仍 pending）
- 12s：选择器返回 `/tmp/bsim-picker-fixture`；界面不导入、不插入路径。

永久回归用 mock timers + 一个 30s 后仍在等待的选择器把同一机制钉住。

## 本该红的检查

`tests/contracts/cockpit-intake-concierge.spec.mjs` 的 BUG-561 用例**断言**了错误分类
（“stalled picker must time out cleanly to recoverable no-picker error”），
`tests/contracts/cockpit-cases-client.spec.mjs` 也断言 timeout → `cases.pickUnavailable`：
检查面是绿的，因为断言写成了错误契约。缺的检查是“人还在选”与“选择器不可用”没有区分，
timeout 只用 40ms 预算验证过。

## 修复编组

- 编组: solo
- rejected 检查: R-041（不把 uiWorkspace 加进顶层 inject）、R-042（文案只进双语字典）、R-043（client 走 rolldown 构建）均不复活

## 修好判据

- 永久回归:
  `tests/contracts/cockpit-intake-concierge.spec.mjs` ::
  `BUG-594: default folder pick waits for a human decision instead of timing out at 10s`
  （默认不再有 10s 人工预算；30s 后仍能导入）
- 永久回归:
  `tests/contracts/cockpit-intake-concierge.spec.mjs` ::
  `BUG-594: explicit picker timeout is a retryable timeout, not "unsupported environment"`
  （显式 timeout → `intake.err.pickerTimeout`，绝不显示 `intake.err.noPicker`）
- Boundary（保持绿）：`no-picker`、取消、导入、Cases 显式 timeout → `cases.pickTimeout`、
  慢导入（`cockpit-view-model.spec.mjs` 的既有用例）。

## 红绿证据

- 先红: `node --test --test-name-pattern="BUG-594" tests/contracts/cockpit-intake-concierge.spec.mjs`
  -> 默认 30s 场景得到 `{ok:false,code:'no-picker'}`；显式 timeout 得到 `no-picker`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-594`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

> 收口：2026-12-05 已复现并定性；按用户指示先只报 bug，本卡暂不落修（`fix: none`），修复编组与判据留给接手人。

## 修复关联

- 选择器动作与错误分类：`packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- Cases 空态选择器超时：`packages/bizsim-pack/src/client/surfaces/cases.mjs`
- 文案：`packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`、
  `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`、
  `packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`dictionaries-en.mjs`
- 永久回归：`tests/contracts/cockpit-intake-concierge.spec.mjs`、
  `tests/contracts/cockpit-cases-client.spec.mjs`
