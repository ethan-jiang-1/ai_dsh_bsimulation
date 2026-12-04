---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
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
