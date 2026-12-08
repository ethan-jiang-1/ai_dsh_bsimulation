---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-settings-validation-and-cross-tab-sync
family: settings-validation-sync
review: agent
reviewed: 2026-12-05
reviewer: subagent:c887ebd2-1569-4d0f-abea-2d863cff8887
review_note: backlog:prove-red BUG-580 RED GREEN; subagent:c887ebd2 PASS on 7f3a1da2
---

# BUG-580: 设置里选『自定义』但文本留空/失焦后，单选框仍勾选自定义、磁盘仍是 auto，且无任何提示

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Run settings）规定「Selecting `custom` opens a text field and never saves empty text (the route answers 400 `custom-requires-text` otherwise); every value resolves through `POSTURE_MAP` ... the entry reads `设置 · <pace>` from that cache ... so it never claims a pace the file does not have」；`openspec/specs/cockpit/projection/spec.md`（Run settings）要求界面反映磁盘落盘状态、保存失败/无效时回滚并明确提示。
- **实际观察**（真实 Chromium 打开 `case-rich` 只读查看器 → 右栏 `设置`）：
  1. 磁盘 `_run-settings.json` 为 `pace="auto"`；点 `档位 → 自定义` 后输入框为空。
  2. 不失焦直接点页面空白处（blur）：**没有**发出保存（磁盘仍 `auto`），但 `自定义` 单选框**仍为 `aria-checked="true"`**、蓝色高亮 + ✓ 保留。
  3. 同一屏左下角输入框的 `SettingsEntry` 却写 `设置 · 自动`；两者当场矛盾，且没有任何错误/说明（没有「请输入自定义档位」）。
  4. 用户若据此认为已切到自定义并关闭/刷新，下一次 H0 实际读到的是 `auto`。
- **证据**：`runtime/explore/evidence/BUG-580/evidence.json`、`runtime/explore/custom-empty2.png`。

## 根因

- `surfaces/settings.mjs` 的选项状态在本组件内乐观更新（点选即 `aria-checked=true`），空文本时 `saveSettingsDraft` 不发请求/被路由 400 拒绝后，没有把受控值回滚到 `persisted` 值，也没有把「空文本无效」呈现为错误；`SettingsEntry` 读的是另一个 cache（`persisted`），因此同屏两个值不一致。
- 必须不受影响的相邻路径：非空自定义文本失焦仍应保存；保存 500 时的回滚（BUG-571）保持；`evidence`/`output` 三组的 `自定义` 同样处理；`SettingsEntry` 不谎报。
- 证伪观察：若空文本失焦后单选框回到 `auto`（或明确显示「必填」且不声称已选自定义），则本卡不成立。

## 复现

1. 在 `SettingsTab` 加载 `pace: 'fast'` 后，点选 `pace` → `custom` 并保持文本为空。
2. 对文本输入框触发 `onBlur()`；修复前 `custom` 的 `aria-checked` 仍为 `true`。

## 本该红的检查

- **状态约束断言面**：`tests/contracts/cockpit-settings-client.spec.mjs` 测过「选 custom 无文本不保存」与「切其他组时不捎带空 custom」，但从未断言「对空 custom 文本失焦后，已勾选单选框必须回滚到 `persisted` 值」。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: 运行设置控件与服务端状态保持一致：未填文本的 `custom` 失焦即回滚到 `persisted`，且跨标签保存按改动字段与服务端最新快照合并，不覆盖他处已落盘字段。
- 同组: `BUG-580` (primary), `BUG-584`
- 不并组: BUG-571（POST 500 回滚）不同：本卡涵盖空自定义失焦回滚与跨标签字段合并。

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `empty custom pace rolls the checked radio back to the persisted value`

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="empty custom pace rolls the checked radio back to the persisted value" tests/contracts/cockpit-settings-client.spec.mjs` -> AssertionError (`true !== false`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-580`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/surfaces/settings.mjs a/packages/bizsim-pack/src/client/surfaces/settings.mjs
--- b/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ a/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -85,11 +85,7 @@ export function SettingsGroup(props) {
               props.save(rawVal);
             }
           },
-          onBlur: function (event) {
-            var rawVal = customInputValue(event);
-            if (String(rawVal || '').trim() !== '') props.save(rawVal);
-            else if (typeof props.revert === 'function') props.revert(field);
-          },
+          onBlur: function () { if (String(text).trim() !== '') props.save(); },
         })
         : null;
       var problem = invalid
```

## 修复关联

- owner：`packages/bizsim-pack/src/client/surfaces/settings.mjs`、`packages/bizsim-pack/src/client/settings.mjs`、`tests/contracts/cockpit-settings-client.spec.mjs`。
- fix change：`openspec/changes/archive/2026-12-05-fix-settings-validation-and-cross-tab-sync/`。
