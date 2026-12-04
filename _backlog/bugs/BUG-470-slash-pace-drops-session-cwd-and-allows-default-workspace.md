---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-470: Slash /pace command ignores session.cwd fallback and lacks dsh-default-workspace guard in onSelect

## 症状

1. `/pace` 斜杠命令在 `session.cwd` 存在而 `ctx.sessions.list` 尚未收录该 `sessionId` 时，`available(session)` 返回 `true` 对用户显示可用，但选择档位触发 `onSelect` 直接抛出 `Error("settings.noWorkspace")`。
2. 在 DSH 默认工作区（`default-workspace`）下触发 `/pace`，与 `SettingsEntry`（`packages/bizsim-pack/src/client/surfaces/settings.mjs`）拒绝修改的行为不同，`/pace` 会直接更新共享内存 store 为 `"fast"` 并向 `POST /bizsim/run-settings` 发送必败的 `400 dsh-default-workspace` 请求。

## 根因

`registerCommands`（`packages/bizsim-pack/src/client/enhancements.mjs`）注册 `name: 'pace'` 命令时，与 `available` 及 `SettingsEntry` 存在双重契约漂移：

- `available(session)` 检查 `session && (session.cwd || sessionCwdOf(ctx, session.sessionId))`，而 `onSelect(option, session)` 仅调用 `sessionCwdOf(ctx, sid)` 遗漏 `session.cwd` 兜底，导致已满足 `available` 的 session 在选中时抛出 `noWorkspace`。
- `onSelect` 未检查 `isDshDefaultWorkspacePath(cwd)`，在受禁的 DSH 默认目录上仍调用 `updateSettings` + `saveSettingsDraft`，既发出无效写请求，又在内存 store 中留下与磁盘不符的档位。

- Boundary：不改变普通项目工作区下 `/pace` 对 `POST /bizsim/run-settings` 的持久化行为；无工作区会话应统一不可用并拒绝静默写入。
- Falsification：若 `sessions.list` 不含 `s1` 时 `onSelect({ id: 'fast' }, { sessionId: 's1', cwd: '/tmp/ws' })` 能正常使用 `session.cwd`，且 `default-workspace` 下 `/pace` 不再发起 `POST /bizsim/run-settings` 并显示禁止原因，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import os from "node:os";
import path from "node:path";
import { mountEnhancements } from "./packages/bizsim-pack/src/client/enhancements.mjs";

let paceCmd = null;
mountEnhancements({
  sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
  inject: (deps, fn) => deps.includes("commandUi") && fn({
    get: (k) => k === "commandUi" ? { register: (d) => { if (d.name === "pace") paceCmd = d; return () => {}; } } : null,
    effect: (cb) => cb(),
  }),
}, (k) => k);

console.log("available=", paceCmd.available({ sessionId: "s1", cwd: "/tmp/ws" }));
try {
  await paceCmd.ui.onSelect({ id: "fast" }, { sessionId: "s1", cwd: "/tmp/ws" });
} catch (e) {
  console.log("onSelect err=", e.message); // settings.noWorkspace
}
'
```

实测输出：`available= true`，`onSelect err= settings.noWorkspace`；若 `sessions.list` 指向 `~/Documents/deepseek-harness/default-workspace`，实测发出 `POST /bizsim/run-settings` 且返回 `{ code: "dsh-default-workspace" }`。

## 本该红的检查

`tests/` 仅测试了 `/bizsim` 导航命令或带完整 `sessions.list` 的正常路径，未对 `registerCommands` 的 `/pace` 分支测试 `session.cwd` 兜底一致性及 `isDshDefaultWorkspacePath` 防护。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
