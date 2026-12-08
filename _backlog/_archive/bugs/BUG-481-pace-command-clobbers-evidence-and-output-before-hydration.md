---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-settings-whatif-and-surfaces
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Batch B (BUG-481..485, 515, 516) independent code and contract review by subagent:e20a4bd5 PASS (172/172 tests, backlog:prove-red RED->GREEN 7/7, test:client:whole 1/1, typecheck, verify:fast).
---

# BUG-481: /pace and SettingsEntry.choosePace overwrite saved evidence and output settings with auto before hydration

## 症状

工作区已持久化保存 `evidence: 'internal_data'` 与 `output: 'board_memo'`，但当客户端刚启动、内存 `settingsEntry(cwd)` 尚未加载完毕前触发 `/pace fast`（或在 `SettingsEntry` 仍在加载时选择档位 `Fast`）后，磁盘上的 `evidence` 和 `output` 会被直接覆盖丢失并退化为 `'auto'`。

## 根因

`registerCommands`（`packages/bizsim-pack/src/client/enhancements.mjs`）的 `/pace` `onSelect` 与 `SettingsEntry`（`packages/bizsim-pack/src/client/surfaces/settings.mjs`）的 `choosePace` 在 `rec.persisted`/`rec.settings` 尚未加载时均直接以 `{ pace: 'auto', evidence: 'auto', output: 'auto' }` 作为基线并向 `POST /bizsim/run-settings` 发送整包覆盖写入；同时 `normalizeRunSettings`（`packages/bizsim-pack/src/lib/run-settings.mjs`）只保留 `locale`，对缺席的 `evidence`/`output` 会用 `'auto'` 填充，最终抹掉工作区原有配置。

- Boundary：已加载完配置的正常切换与全量保存行为保持不变；未完成加载时只修改 `pace` 不得覆写未知的 `evidence` / `output` 字段。
- Falsification：若在磁盘预先写入 `{ evidence: 'internal_data', output: 'board_memo' }` 后，立刻在未预热 `settingsEntry` 的新客户端执行 `/pace fast`，磁盘仍保留 `evidence: 'internal_data'` 与 `output: 'board_memo'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { mountEnhancements } from "./packages/bizsim-pack/src/client/enhancements.mjs";
import { writeRunSettings, readRunSettings } from "./packages/bizsim-pack/src/lib/run-settings.mjs";
import { resetSettings } from "./packages/bizsim-pack/src/client/settings.mjs";
import { registerCockpitRoutes } from "./packages/bizsim-pack/src/cockpit/routes.mjs";

const tmp = fs.mkdtempSync("/tmp/pace-clobber-");
writeRunSettings(tmp, { pace: "auto", evidence: "internal_data", output: "board_memo" });
resetSettings();
let paceCmd = null;
mountEnhancements({
  sessions: { list: { getSnapshot: () => ({ byId: { s1: { sessionId: "s1", cwd: tmp } } }) } },
  inject: (d, fn) => d.includes("commandUi") && fn({
    get: (k) => k === "commandUi" ? { register: (c) => { if (c.name === "pace") paceCmd = c; return () => {}; } } : null,
    effect: (cb) => cb(),
  }),
}, (k) => k);
const routes = new Map();
registerCockpitRoutes({ connection: { requestRejection: () => undefined }, webServer: { register: (r) => { routes.set(r.path, r.handler); return () => {}; } } });
const origFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const buf = Buffer.from(String(init?.body || ""));
  const req = { method: init?.method || "GET", url, async *[Symbol.asyncIterator]() { yield buf; }, destroy() {} };
  return new Promise((resolve) => {
    const res = { status: 200, writeHead(s) { res.status = s; }, end(b) { resolve({ ok: res.status < 400, status: res.status, json: async () => JSON.parse(String(b)) }); } };
    routes.get(url.split("?")[0])(req, res);
  });
};
await paceCmd.ui.onSelect({ id: "fast" }, { sessionId: "s1", cwd: tmp });
globalThis.fetch = origFetch;
console.log(readRunSettings(tmp));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ pace: 'fast', evidence: 'auto', output: 'auto', ... }`，原 `'internal_data'` 与 `'board_memo'` 丢失。

## 本该红的检查

`tests/` 仅在事先预热 `settings` 后测试 `/pace`，未测冷启动未水合前改 `pace` 是否保留已落盘的其他字段。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Cockpit settings updates, What-If bounds/reset, case ordering, effect parsing, process phase state, and brief readiness projection guards across `src/lib/run-settings.mjs`, `src/client/**`, and `src/cockpit/process.mjs`.
- 同组: BUG-481-pace-command-clobbers-evidence-and-output-before-hydration, BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min, BUG-483-group-cases-sorts-null-updatedat-above-valid-dates, BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes, BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked, BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches, BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness
- 不并组: BUG-497/512/513 (skills & PEV-C templates)

## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.mjs :: pace slash command and SettingsEntry.choosePace send partial pace update before hydration without resetting evidence or output
- 边界保持绿色: pre-hydrated settings save (`SETTINGS_FIELDS`) and backend `writeRunSettings` partial merge (`tests/lib/run/run-settings.spec.mjs`) pass cleanly.

## 红绿证据

- 先红: `node --test --test-name-pattern="pace slash command and SettingsEntry.choosePace send partial pace update before hydration without resetting evidence or output" tests/contracts/cockpit-settings-client.spec.mjs` -> failed (sent `evidence: 'auto', output: 'auto'` before hydration)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-481-pace-command-clobbers-evidence-and-output-before-hydration`

```diff
--- a/packages/bizsim-pack/src/client/enhancements.mjs
+++ b/packages/bizsim-pack/src/client/enhancements.mjs
@@ -89,8 +89,9 @@
         if (isDshDefaultWorkspacePath(cwd)) throw new Error(tr(t, 'settings.dshDefaultWorkspace'));
         var rec = settingsEntry(cwd);
-        var loaded = rec && (rec.persisted || rec.settings);
-        var base = loaded ? Object.assign({}, loaded) : null;
-        var next = base ? Object.assign(base, { pace: option.id }) : { pace: option.id };
-        if (base) updateSettings(cwd, next);
+        var base = rec && (rec.persisted || rec.settings)
+          ? Object.assign({}, rec.persisted || rec.settings)
+          : { pace: 'auto', evidence: 'auto', output: 'auto' };
+        var next = Object.assign(base, { pace: option.id });
+        updateSettings(cwd, next);
         return Promise.resolve(saveSettingsDraft(cwd, next));
       },
--- a/packages/bizsim-pack/src/client/surfaces/settings.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/settings.mjs
@@ -228,7 +228,6 @@
           return;
         }
-        var loaded = view && (view.persisted || view.settings);
-        var next = loaded ? Object.assign({}, loaded, { pace: pace }) : { pace: pace };
-        if (loaded) updateSettings(workspace, next);
+        var next = Object.assign({}, view && view.settings ? view.settings : {}, { pace: pace });
+        updateSettings(workspace, next);
         saveSettingsDraft(workspace, next);
       };
--- a/packages/bizsim-pack/src/lib/run-settings.mjs
+++ b/packages/bizsim-pack/src/lib/run-settings.mjs
@@ -283,14 +283,11 @@
   fs.mkdirSync(dir, { recursive: true });
   const recordedResult = readRunSettingsResult(workspace);
-  const recordedSettings = recordedResult.ok ? recordedResult.settings : defaultRunSettings();
-  const recorded = recordedSettings.locale;
-  const inputRecord = input && typeof input === 'object' && !Array.isArray(input) ? /** @type {Record<string, any>} */ (input) : {};
-  const merged = { ...recordedSettings, ...inputRecord };
-  const requested = 'locale' in inputRecord ? inputRecord.locale : undefined;
+  const recorded = recordedResult.ok ? recordedResult.settings.locale : null;
+  const requested = input !== null && typeof input === 'object' && 'locale' in input ? input.locale : undefined;
   const cleaned = typeof requested === 'string' ? requested.trim() : '';
   // Surrounding whitespace is the same value, not an unknown one that silently
   // keeps the old locale; an unknown value still preserves the recorded one.
   const locale = cleaned === 'zh' || cleaned === 'en' ? cleaned : recorded;
-  const next = normalizeRunSettings({ ...merged, locale, updatedAt: new Date().toISOString() });
+  const next = normalizeRunSettings({ ...input, locale, updatedAt: new Date().toISOString() });
   const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
   let committed = false;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-settings-whatif-and-surfaces/`
- `packages/bizsim-pack/src/lib/run-settings.mjs` (`writeRunSettings`)
- `packages/bizsim-pack/src/client/enhancements.mjs` (`/pace`)
- `packages/bizsim-pack/src/client/surfaces/settings.mjs` (`SettingsEntry.choosePace`)
- `tests/lib/run/run-settings.spec.mjs`
- `tests/contracts/cockpit-settings-client.spec.mjs`
