---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-584: 两个标签页同时改运行设置时整对象覆盖：A 存的『快』被 B 的旧缓存静默写回 auto，A 界面仍显示快

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Run settings）与 `openspec/specs/cockpit/projection/spec.md`（Run settings）要求设置面板与输入框标签真实反映磁盘落盘状态（"the entry reads `设置 · <pace>` from that cache ... so it never claims a pace the file does not have"）；`CHARTER.md` §2（One state writer）与设置写入的 serialized-writer 契约要求一次用户保存不覆盖另一位已落盘的字段。
- **实际观察**（真实 Chromium，同一 DSH home 两个标签页打开同一 `case-rich` viewer 的 `设置`，两次加载都基于 pace=auto/evidence=auto）：
  1. 标签 A 点 `档位 → 快`：磁盘变为 `pace="fast", evidence="auto"`，A 的 `快` 卡片 checked。
  2. 标签 B（缓存仍是 pace=auto）点 `证据 → 内部数据`：磁盘被写成 **`pace="auto", evidence="internal_data"`** —— A 已落盘的 `fast` 被静默回滚为 `auto`。
  3. 此时标签 A 的 `快` 仍为 checked、无错误提示；A 的用户以为设置还是 fast，但 H0 下一次读到的是 auto。
  4. 根因可确定：`settings.mjs` 的 `saveSettingsDraft` 把整份 `settingsForSave(draft, current.persisted)`（B 的旧缓存）POST 到 workspace 级单文件；服务端无 revision/字段级合并，A 的字段被 B 的旧值覆盖。
- **证据**：`runtime/explore/evidence/BUG-584/evidence.json`、`settings-2tab-A.png`、`settings-2tab-B.png`、复现脚本 `runtime/explore/settings-2tab2.mjs`。

## 根因

- 客户端 `settings.mjs` 的每个标签页各有一份 workspace 设置缓存；保存时用本地 `draft` + 本地 `persisted` 组装**整对象**，通过 `POST /bizsim/run-settings` 覆盖 workspace 级单文件。两个标签页不同步（无 BroadcastChannel/storage 事件/refetch-before-save），后保存者用旧值覆盖先保存者的字段。
- 服务端 `writeRunSettings` 只校验并写整文件，没有 revision/precondition 或字段级 merge，因此无法发现写入基于过期快照。
- 必须不受影响的相邻路径：同一标签内的保存队列（writeSeq/writeChain）仍保序；BUG-571 的 500 回滚行为不变；`locale` handoff 与自定义空文本回退不变；同一字段的并发保存仍以最后写入为准（那是用户预期）。
- 证伪观察：若 B 保存前重新读取或服务端拒绝过期 revision，使 A 的 pace=fast 保留，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: 设置保存必须只作用于用户改动的字段，或带 revision 的整对象写并在冲突时重读，不得用过期快照覆盖他处已落盘字段。
- 不并组: BUG-571（单标签 500 回滚）不同：那是失败回滚；BUG-580（空自定义）不同；BUG-550（Enter 未保存）不同。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `BUG-584: a stale tab save cannot revert another tab's persisted field`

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
