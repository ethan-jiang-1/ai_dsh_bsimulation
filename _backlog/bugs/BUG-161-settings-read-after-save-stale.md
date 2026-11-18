---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: cockpit-cases-settings-freshness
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

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/client/settings.mjs`。同类位置：
[BUG-160](BUG-160-settings-locale-starved-by-failed-save.md) 的 read/write 串行。
