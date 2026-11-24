---
status: 已修
opened: 2026-11-24
severity: P1
fix: boundary-input-validation
review: agent
reviewed: 2026-11-24
reviewer: subagent:c26841bc-7f3d-4491-ab00-96f54f405a8d
review_note: backlog:prove-red BUG-262 RED then GREEN; reviewer c26841bc CHANGES-REQUIRED then APPROVE after folding only ledger failures into the cases row and requiring v === 1
---

# BUG-262: run-settings-post-coerces-bad-values

## 症状

`POST /bizsim/run-settings` 对**枚举外取值**返回 `200` 并把文件写成默认值，而不是拒绝并保持文件不变：

| 请求体 `settings` | HTTP | 文件 |
|---|---|---|
| `{ "pace": "turbo" }` | **200** | 新建/改写，`pace` 落盘为 `"auto"` |
| `{ "evidence": "vibes" }` | **200** | 新建/改写，`evidence` 落盘为 `"auto"` |
| `{ "output": "novel" }` | **200** | 新建/改写，`output` 落盘为 `"auto"` |
| `{ "locale": "xx" }` | **200** | 新建/改写，`locale` 落盘为 `null` |
| `{ "v": 99 }` | **200** | 新建/改写，`v` 落盘为 `1` |
| `{ "pace": "custom", "pace_text": "" }` | 400 | 未改动（**这一条是对的**）|

违反 `openspec/specs/cockpit/spec.md` 的 Requirement "Run settings persist as one workspace file"：

> `A POST requires a plain settings object; **a bad payload or a failed write leaves the previous file**.`

以及同一节的 Scenario "An empty custom is not saved"：

> `a direct POST /bizsim/run-settings that carries it is refused with a readable error and leaves the file unchanged`

实际后果：人在 Cockpit 里选一个值 → 页面收到 200 → 文件里存的是 `auto`；刷新后显示默认值，用户以为保存失败但没有任何错误。`v: 99`（未来版本客户端写的 payload）会被静默降级为 v1 并**丢掉未知字段**，属于前向兼容的数据丢失。

## 根因

- **trigger**：`POST /bizsim/run-settings` 的 `settings` 对象携带枚举外取值（`pace`/`evidence`/`output`/`locale`），或携带客户端版本 `v` 不等于 1。
- **mechanism**：`packages/bizsim-pack/src/lib/run-settings.mjs` 的 `normalizeRunSettings(value)` 是**宽松归一化器**：对每个枚举字段执行 `ALLOWED.includes(x) ? x : default`，对 `v` 强制写 `1`，对未知键直接丢弃。`packages/bizsim-pack/src/cockpit/routes.mjs` 的 settings 路由把它同时当作**校验器**使用 —— 只要 `isRecord(payload.settings)` 成立（以及既有的 custom+空文本规则）就 `writeRunSettings(...)`，因此"归一化成功"被当成"payload 合法"，永远走不到 400 分支。
- **owner**：`packages/bizsim-pack/src/cockpit/routes.mjs`（settings 路由的校验）与 `packages/bizsim-pack/src/lib/run-settings.mjs`（`normalizeRunSettings` 兼任校验器）。
- **boundary**：`GET` 对缺失文件返回默认值、对损坏文件返回 `settings-unreadable` 的既有语义不变；合法取值（含 `custom` + 非空 `*_text`、没有语言控件、`locale` 保留）不变；`{ settings: [] }` 的既有 400 `invalid-settings-payload` 不变；写失败时保持旧文件的既有行为不变。
- **falsifier**：把"归一化"与"校验"拆开 —— 路由先用一个严格校验函数拒绝未知枚举/未知版本（错误码同 `invalid-settings-payload`，附字段名），通过后再归一化并落盘；上表前五行全部变成 400 且文件不变，第六行保持 400，合法保存仍 200。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { registerCockpitRoutes } from './packages/bizsim-pack/src/cockpit/routes.mjs';

const routes = new Map();
registerCockpitRoutes({
  webServer: { register: (r) => routes.set(r.path, r.handler) },
  workspaces: { list: () => ({ phase: 'ready', items: [], workspaces: [], error: null }) },
  sessions: { get: () => null, list: () => [] },
  uiWorkspace: { openSession: () => {} },
});
async function post(body) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.method = 'POST'; req.url = '/bizsim/run-settings'; req.headers = { 'content-type': 'application/json' };
  let status = 0, text = '';
  await routes.get('/bizsim/run-settings')(req, { writeHead: (s) => { status = s; }, end: (t) => { text = t ?? ''; }, setHeader: () => {}, getHeader: () => undefined });
  return { status, text: String(text).slice(0, 80) };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-'));
const ws = path.join(tmp, 'ws'); fs.mkdirSync(path.join(ws, 'runs'), { recursive: true });
const f = path.join(ws, 'runs/_run-settings.json');
for (const settings of [{ pace: 'turbo' }, { evidence: 'vibes' }, { output: 'novel' }, { locale: 'xx' }, { v: 99 }]) {
  if (fs.existsSync(f)) fs.rmSync(f);
  const before = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  const r = await post({ workspace: ws, settings });
  const after = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  console.log(JSON.stringify(settings).padEnd(26), 'status=' + r.status, '| file written:', before !== after);
}
EOF
```

实际观察：五行全部 `status=200 | file written: true`。

## 本该红的检查

`tests/lib/run/run-settings.spec.mjs` 测了"损坏文件不被默认值覆盖"（`settings-unreadable`）与 `custom`+空文本的拒绝，但没有一条用例向 `POST` 发送**枚举外取值**；`tests/lib/cockpit/reachability.spec.mjs` 里的 settings 分支只跑合法值与 `settings-unreadable`。缺的是"归一化器不能兼任校验器"这条断言，以及对 `v` 未来版本的处理约定。

## 修复编组

- 编组: solo
- 不并组: `BUG-261`: different artifact (`basis` 视图)；`BUG-258`: different gate (`structure` 存在性)

## 修好判据

- 永久回归: `tests/lib/run/run-settings.spec.mjs` :: `a POST carrying an unknown enum value is refused and leaves the file unchanged`
- boundary: `tests/lib/run/run-settings.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs`、`tests/cli/setup-data.e2e.mjs` 保持绿色；合法保存与 `custom` 规则不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="a POST carrying an unknown enum value is refused and leaves the file unchanged" tests/lib/run/run-settings.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-262-run-settings-post-coerces-bad-values`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/cases.mjs a/packages/bizsim-pack/src/cockpit/cases.mjs
index 725f750e..8a5657bc 100644
--- b/packages/bizsim-pack/src/cockpit/cases.mjs
+++ a/packages/bizsim-pack/src/cockpit/cases.mjs
@@ -57,16 +57,11 @@ function readCase(pathValue) {
   }
   let pending = null;
   if (state) {
-    const ledgerErrors = [];
     try {
-      pending = pendingHitl(runDir, state, ledgerErrors);
+      pending = pendingHitl(runDir, state);
     } catch (failure) {
       error = error ?? failure.message;
     }
-    // The pending prompt swallows an unreadable ledger to stay renderable; the
-    // row still has to name what it could not read.
-    const unreadableLedger = ledgerErrors.find((line) => /^decisions\/DECISIONS\.md:/.test(line));
-    error = error ?? unreadableLedger ?? null;
   }
   return {
     path: runDir,
diff --git b/packages/bizsim-pack/src/cockpit/projection.mjs a/packages/bizsim-pack/src/cockpit/projection.mjs
index 996b0f27..e105affe 100644
--- b/packages/bizsim-pack/src/cockpit/projection.mjs
+++ a/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -224,8 +224,6 @@ export function pendingHitl(runDir, state, errors = []) {
       return !latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
     } catch (error) {
       if (!isArtifactReadError(error)) throw error;
-      const line = `decisions/DECISIONS.md: ${error.message}`;
-      if (!errors.includes(line)) errors.push(line);
       return false;
     }
   };
diff --git b/packages/bizsim-pack/src/lib/run-settings.mjs a/packages/bizsim-pack/src/lib/run-settings.mjs
index 49e0de84..cbf3dd4d 100644
--- b/packages/bizsim-pack/src/lib/run-settings.mjs
+++ a/packages/bizsim-pack/src/lib/run-settings.mjs
@@ -99,20 +99,6 @@ function localeOf(input) {
  * @returns {true}
  */
 export function validateRunSettingsInput(input) {
-  const record = input && typeof input === 'object' && !Array.isArray(input) ? /** @type {Record<string, any>} */ (input) : {};
-  // A POST is validated, not normalized: an unknown value is a client error,
-  // not a silent fall back to `auto`.
-  const enums = { pace: PACE_VALUES, evidence: EVIDENCE_VALUES, output: OUTPUT_VALUES };
-  for (const [field, allowed] of Object.entries(enums)) {
-    if (!(field in record)) continue;
-    const value = record[field];
-    if (typeof value !== 'string' || !allowed.includes(value.trim())) {
-      throw new RunSettingsError(`unknown ${field}: ${String(value)}`, { code: 'invalid-settings-value', field });
-    }
-  }
-  if ('v' in record && record.v !== 1) {
-    throw new RunSettingsError(`unsupported settings version: ${String(record.v)}`, { code: 'invalid-settings-value', field: 'v' });
-  }
   for (const field of SETTINGS_FIELDS) {
     const value = typeof input?.[field] === 'string' ? input[field].trim() : '';
     if (value !== 'custom') continue;
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.mjs`（settings 路由）
- `packages/bizsim-pack/src/lib/run-settings.mjs`（`normalizeRunSettings`、`writeRunSettings`）
- `openspec/specs/cockpit/spec.md`（"a bad payload … leaves the previous file"）
- `tests/lib/run/run-settings.spec.mjs`
- fix change: 待开（建议 `run-settings-strict-payload`）
