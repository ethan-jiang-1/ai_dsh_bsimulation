---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-cockpit-composer-and-intake-ui
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:5607d517-2ad8-4de5-9321-dc74f2bfca34
review_note: backlog:prove-red BUG RED then GREEN; archived in 2026-12-04-fix-cockpit-composer-and-intake-ui
---

# BUG-460: SettingsTab 选择 custom 未填文本未落盘时，SettingsEntry 已提前在输入框显示“设置 · 自定义”而磁盘仍为 auto

## 症状

在 `SettingsTab` 中点击 `档位 -> 自定义`（`pace = "custom"`）且尚未填写自定义文本（`pace_text = ""`）时，`SettingsTab` 自身正确拦截未落盘（并在保存其它分组时回退为 `auto` 落盘，同时在下方提示“自定义需要写出要求，空着不会保存”）；但输入框左下角的 `SettingsEntry` 按钮标签立即从“设置 · 自动”跳变为“设置 · 自定义”（`Custom`），向用户宣称已切换为尚未写入文件的无效档位（违反 `settingsEntryLabel` 声明契约：“the label never claims a value the file does not have”）。

## 根因

`packages/bizsim-pack/src/client/surfaces/settings.mjs` 中 `SettingsTab` 的 `change(field, value)` 在 `value === 'custom'` 时先调用 `updateSettings(workspace, next)` 直接将共享缓存 `current.settings.pace` 改为 `'custom'`，随后提前 `return` 不做保存；而 `SettingsEntry` 与 `SettingsTab` 共用 `current.settings` 缓存，`settingsEntryLabel` 仅检查 `SETTINGS_PACE_VALUES.indexOf(view.settings.pace) >= 0`，未区分“尚未伴随非空 `*_text` 真正生效/落盘的 `custom` 选中态”。trigger 为用户在设置面板点选 `custom` 但未填文本（或清空文本），mechanism 为内存草稿态通过共享 store 污染了输入框对外展示的已生效档位标签，symptom 为 `SettingsEntry` 显示的档位与磁盘 `_run-settings.json` 实际值（H0 将读取的值）不一致。Adjacent boundary：带有非空 `pace_text` 并成功保存后的 `custom` 应显示 `设置 · 自定义`，`SettingsTab` 展开自定义输入框的本地编辑体验不得丢失；可通过在 `pace = "custom", pace_text = ""` 时读取 `settingsEntryLabel` 证伪。

## 复现

```sh
node --input-type=module -e '
import { settingsEntryLabel } from "./packages/bizsim-pack/src/client/surfaces/settings.mjs";
const t = (k) => k;
console.log(settingsEntryLabel(t, { settings: { pace: "custom", pace_text: "" }, error: null, saveError: null, localeError: null }));
// 返回拼接 custom 文案而非继续显示已落盘值 auto
'
```

## 本该红的检查

`tests/client/` 对 `settingsEntryLabel` 的测试仅检查了 `error`/`saveError`/`localeError`/`auto`/`fast`，未测试 `pace: "custom"` 且 `pace_text: ""` 的未落盘草稿态。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: DSH 输入区与空白页引导在窄视口、工作区状态及草稿保护下保持布局与状态一致性。
- 同组: BUG-448

## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.mjs :: settingsEntryLabel falls back to persisted or auto pace while custom draft text is empty
- 边界保持绿色: 当 `pace === 'custom'` 且 `pace_text` 非空（已填写要求）时，正常显示 `设置 · 自定义`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="settingsEntryLabel falls back to persisted or auto pace while custom draft text is empty" tests/contracts/cockpit-settings-client.spec.mjs` -> AssertionError (`'Settings · Custom' !== 'Settings · Auto'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-460-settings-entry-claims-unsaved-empty-custom-pace`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -27,13 +27,6 @@ import { fill, tr } from '../style.mjs';
       if (view.saveError) return base;
       var pace = view.settings.pace;
       if (SETTINGS_PACE_VALUES.indexOf(pace) < 0) return base;
-      if (pace === 'custom' && String(view.settings.pace_text || '').trim() === '') {
-        var persistedPace = view.persisted && view.persisted.pace;
-        var persistedText = view.persisted ? String(view.persisted.pace_text || '').trim() : '';
-        pace = SETTINGS_PACE_VALUES.indexOf(persistedPace) >= 0 && !(persistedPace === 'custom' && persistedText === '')
-          ? persistedPace
-          : 'auto';
-      }
       return fill(tr(t, 'settings.entryWith'), {
         entry: base,
         pace: tr(t, 'settings.pace.' + pace),
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/surfaces/settings.mjs` (`settingsEntryLabel`), `packages/bizsim-pack/src/client/settings.mjs` (`settingsSnapshot` 导出 `persisted`)
- 回归测试: `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cockpit-composer-and-intake-ui/` (commit `127005ba`)
- 同类位置检查: `evidence` 与 `output` 分组不渲染到输入框标签；`settingsForSave` 已有同构回退逻辑。
