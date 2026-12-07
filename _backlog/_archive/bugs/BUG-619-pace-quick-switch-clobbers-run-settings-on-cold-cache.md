---
status: 已修
opened: 2026-12-07
severity: P1
fix: fix-cockpit-locale-and-settings-sync
family: cockpit-022-locale-and-settings-sync
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-619-pace-quick-switch-clobbers-run-settings-on-cold-cache RED then GREEN; archived with fix-cockpit-locale-and-settings-sync
---

# BUG-619: /pace command and SettingsEntry clobber saved evidence/output/locale when settings cache is cold

## 症状

在工作区已有 `_run-settings.json`（含 `pace: "custom", pace_text: "Finish in 2 hours"` 以及已保存的 `evidence`/`output`/`locale`）但客户端设置缓存尚未加载（`settingsEntry(cwd)` 无 `persisted`/`settings`）时：
1. 执行 `/pace fast` 斜杠命令或在 `SettingsEntry` 快捷下拉菜单点选节奏，客户端仅 POST `{ pace: "fast" }` 而遗漏 `pace_text: ""`，后端 `writeRunSettings` 合并后把旧的自定义 `pace_text` 残留在磁盘上（后续切换自定义时旧文案会错误复活）；
2. 若 `/pace` 保存请求遇到 HTTP 500 失败，`saveSettingsDraft` 返回 `null` 而 `onSelect` 直接 resolve，DSH 命令 UI 无法获知保存失败。

违反 `openspec/specs/cockpit/projection/spec.md`「Run settings validate, serialize, persist per workspace, and resolve to posture」的字段清理与显式失败要求。

## 根因

1. `packages/bizsim-pack/src/client/enhancements.mjs:90` 与 `packages/bizsim-pack/src/client/surfaces/settings.mjs:298` 在 `loaded` 为空时仅构造 `{ pace: option.id }` 而未附带 `pace_text: ''`；
2. `/pace` 的 `onSelect` 未在 `saved === null` 时抛出错误，导致 HTTP 失败被静默吞掉。

- Boundary：冷缓存与热缓存下 `evidence`/`output`/`locale` 均通过宿主 `writeRunSettings` 完整保留，不阻塞在未水合的 GET 上；切到预设节奏必须清空 `pace_text`；HTTP 200 正常 resolve，HTTP 500 时 `/pace` 必须 reject。
- Checked rejected：`R-001`、`R-042`。

## 复现

1. 清空客户端设置缓存（`resetSettings()`），磁盘存有 `{ pace: "custom", pace_text: "Finish in 2 hours", evidence: "public_research", output: "board_memo", locale: "en" }`；
2. 触发 `/pace` 的 `onSelect({ id: 'fast' }, { cwd })` 或冷缓存 `SettingsEntry` 快捷节奏项，观察 `disk.pace_text` 未被清空；
3. 让 `POST /bizsim/run-settings` 返回 HTTP 500，观察 `/pace` 静默 resolve `null` 而未 reject。

## 本该红的检查

`tests/contracts/cockpit-settings-client.spec.mjs` 仅验证了冷缓存 POST 不发送 `evidence`/`output`，未验证 `pace_text` 清空与 `/pace` HTTP 500 失败传播（场景覆盖缺失）。

## 修复编组

- 编组: cluster
- 共同契约: DSH 0.2.2 多语言回退与工作区运行设置持久化必须保真，不得覆写既有设置或对缺失工作区误报读取失败
- 同组: BUG-618, BUG-620

## 修好判据

- 永久回归: `tests/contracts/cockpit-settings-client.spec.mjs` :: `/pace and SettingsEntry cold-cache quick switch clear stale pace_text and fail loud on error`
- Boundary：冷缓存与热缓存下 `evidence`/`output`/`locale` 完整保留且 `pace_text` 清空；`/pace` 遇到 HTTP 500 时返回 rejected Promise。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="/pace and SettingsEntry cold-cache" tests/contracts/cockpit-settings-client.spec.mjs` -> FAIL (`AssertionError: /pace on cold cache must clear stale custom pace_text`)
- 后绿: `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-settings-client.spec.mjs` -> PASS (38/38)
- 变异: `pnpm backlog:prove-red BUG-619-pace-quick-switch-clobbers-run-settings-on-cold-cache`

```diff
diff --git a/packages/bizsim-pack/src/client/enhancements.mjs b/packages/bizsim-pack/src/client/enhancements.mjs
--- a/packages/bizsim-pack/src/client/enhancements.mjs
+++ b/packages/bizsim-pack/src/client/enhancements.mjs
@@ -86,17 +86,10 @@ function registerCommands(ctx, commandUi, t) {
         if (isDshDefaultWorkspacePath(cwd)) throw new Error(tr(t, 'settings.dshDefaultWorkspace'));
         var rec = settingsEntry(cwd);
         var loaded = rec && (rec.persisted || rec.settings);
-        var patch = { pace: option.id, pace_text: '' };
         var base = loaded ? Object.assign({}, loaded) : null;
-        var next = base ? Object.assign(base, patch) : patch;
+        var next = base ? Object.assign(base, { pace: option.id, pace_text: '' }) : { pace: option.id };
         if (base) updateSettings(cwd, next);
-        return Promise.resolve(saveSettingsDraft(cwd, next, base ? patch : null)).then(function (saved) {
-          if (!saved) {
-            var latest = settingsEntry(cwd);
-            throw new Error((latest && latest.saveError) || tr(t, 'settings.saveFailed', 'save failed'));
-          }
-          return saved;
-        });
+        return Promise.resolve(saveSettingsDraft(cwd, next, base ? { pace: option.id, pace_text: '' } : null));
       },
     },
   });
diff --git a/packages/bizsim-pack/src/client/surfaces/settings.mjs b/packages/bizsim-pack/src/client/surfaces/settings.mjs
--- a/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -296,10 +295,9 @@ import { fill, tr } from '../style.mjs';
           return;
         }
         var loaded = view && (view.persisted || view.settings);
-        var patch = { pace: pace, pace_text: '' };
-        var next = loaded ? Object.assign({}, loaded, patch) : patch;
+        var next = loaded ? Object.assign({}, loaded, { pace: pace, pace_text: '' }) : { pace: pace };
         if (loaded) updateSettings(workspace, next);
-        saveSettingsDraft(workspace, next, loaded ? patch : null);
+        saveSettingsDraft(workspace, next, loaded ? { pace: pace, pace_text: '' } : null);
       };
       return React.createElement('span', { className: 'bsim-entry-split', ref: containerRef },
         React.createElement(DshButton, {
```

## 修复关联

- change: `fix-cockpit-locale-and-settings-sync`
- files: `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-settings-client.spec.mjs`
