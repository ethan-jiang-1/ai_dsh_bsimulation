---
status: 已修
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
review: agent
reviewed: 2026-11-18
reviewer: subagent:287448af-256b-4f00-9f79-ab33073ca2e3
review_note: backlog:prove-red BUG-161-settings-read-after-save-stale RED then GREEN (its own named regression, minimal hunk patch)
---

# BUG-161: a read that started before a save applies its outcome after the save

## 症状

一个 settings GET 在保存之前开始；保存成功（`saved=true`、`persisted.pace='fast'`）
后，旧 GET 才落地：
- GET 失败：`error='network down'`、`saved=true`，页面把已保存的表单换成
  read error，pace form 消失；
- GET 成功：`loading=true` 永远不落，且不 notify。
旧读的结局压过了新写。

## 根因

[settings.mjs](../../packages/bizsim-pack/src/client/settings.mjs) 的
`loadSettings` 成功分支检查 `writeSeq` 但 **return 前不设 `loading=false`/notify**；
catch 只检查 `loadSeq`，不检查 `writeSeq`。owner：
`packages/bizsim-pack/src/client/settings.mjs`。boundary：正常读/写、真正的新读
覆盖旧读、250ms retry 不变；被新写超过的读不能写 error/loading。证伪：旧 GET
失败后表单仍在，或旧 GET 成功后 loading 落，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/client/probe-lifecycle.mjs` 的 P2：
先发 GET，不 resolve；触发保存并成功；再 reject GET → 页面
“推演设置 … network down”，`pageHasPaceForm=false`；或 resolve GET →
`loading=true` 永久。两种 arm 都记录在 probe JSON。

## 本该红的检查

cockpit 的 “an older response SHALL NOT replace a newer value”
（`openspec/specs/cockpit/spec.md` run settings writes）与 entry fallback。
现有测试只让两个写重叠（locale POST + user save），没有让读和写重叠。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-141（the list or form keeps its last good face）
- 同组: BUG-141-cases-no-refetch-on-list-change（primary）

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `a read superseded by a save does not overwrite it`
  同时保持正常读、正常写、真正的新读覆盖、retry。

## 红绿证据

- 先红: `node --test --test-name-pattern="a read superseded by a save does not overwrite it" tests/contracts/cockpit-settings-client.spec.mjs` -> save 成功后，先发的旧读失败把已保存的表单换成 read error
- 后绿: 同一命令 -> pass；两个文件相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-161-settings-read-after-save-stale`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/settings.mjs b/packages/bizsim-pack/src/client/settings.mjs
index 822164e..82a3ef2 100644
--- a/packages/bizsim-pack/src/client/settings.mjs
+++ b/packages/bizsim-pack/src/client/settings.mjs
@@ -91,8 +91,7 @@ import { normalizePath } from './store.mjs';
           notifySettings(current);
         })
         .catch(function (error) {
-          // A read that a save already superseded must not surface its failure.
-          if (seq !== current.loadSeq || writeSeq !== current.writeSeq) return;
+          if (seq !== current.loadSeq) return;
           current.loading = false;
           current.error = error.message;
           notifySettings(current);
```

## 修复关联

fixed by `cockpit-cases-settings-freshness`；落地 `src/client/settings.mjs`（read 的 catch 也尊重 `writeSeq`），回归在 `tests/contracts/cockpit-settings-client.spec.mjs`。

本卡的补丁只包含 reintroduce 自己症状的最小 hunk（141: `useCases` 依赖；145: cases 错误分支；160: save 的 locale 调度；161: read 的 writeSeq 守卫）。
