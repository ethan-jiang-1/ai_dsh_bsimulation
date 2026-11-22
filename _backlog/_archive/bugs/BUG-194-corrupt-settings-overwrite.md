---
status: 已修
opened: 2026-11-22
severity: P2
fix: read-failure-attribution
review: agent
reviewed: 2026-11-22
reviewer: subagent:0afc3539-0c4e-4725-a2ea-11341dc1331e
review_note: backlog:prove-red BUG-194-corrupt-settings-overwrite RED then GREEN; BUG-195-null-brief-reported-missing RED then GREEN. REVIEW PASS (subagent 0afc3539): missing/unreadable split, GET 500 settings-unreadable with bytes preserved, explicit save may replace, client never writes a failed read back, non-object brief unreadable, no test bent.
---

# BUG-194: A corrupt settings file is silently replaced by defaults on page load

## 症状

`<workspace>/runs/_run-settings.json` 是一份被截断的 JSON（模拟并发写/磁盘中断）：

```text
before:
{"v":1,"pace":"slow",
```

刷新页面后，文件被**自动改写成默认值**，原 `pace: slow` 丢失：

```text
after:
{
  "v": 1,
  "pace": "auto",
  "pace_text": "",
  "evidence": "auto",
  "evidence_text": "",
  "output": "auto",
  "output_text": "",
  "locale": "zh",
  "updatedAt": "2026-11-22T00:52:18.528Z"
}
```

页面没有任何“设置文件读不了/被重置”的提示；composer 入口显示 `设置 · 自动`，像是在
声称一个成功的读取。`openspec/specs/cockpit/spec.md` 的
“The composer settings entry names the current pace” 明确要求：
“While loading, **after a read failure**, after a save failure, or with no workspace, the
entry SHALL NOT claim a pace; it SHALL render a deterministic fallback.” 这里的读失败
被伪装成“文件不存在 → 默认 auto”，于是入口声称了 `auto`。

## 根因

触发：settings 文件存在但无法解析（或不可读），且页面挂载时执行 locale handoff。
机制：`packages/bizsim-pack/src/lib/run-settings.mjs` 的 `readRunSettings` 用
`try { JSON.parse(...) } catch { return defaultRunSettings(); }` 把**所有**读取/解析错误
折成默认值；客户端 `settings.mjs` 的 locale handoff 随后把 `{...defaults, locale}` 写回，
`writeRunSettings` 的原子 rename 覆盖了原文件。结果：

- 客户端永远看不到 read failure，`settings.entryUnread` 对损坏文件不可达；
- 一次页面挂载就把用户设置重置为 auto/zh，且没有确认；
- 下游 `resolveDeliveryLanguage` 也会把损坏文件当“无记录”，回退 zh。

owner：`packages/bizsim-pack/src/lib/run-settings.mjs`（`readRunSettings` 的 catch-all）。
boundary：真正不存在的文件仍返回默认值且 entry 显示 `设置 · 自动`；合法的部分字段仍
normalize；损坏文件应返回一个可区分的 read error，客户端不应自动写回，entry 显示 fallback；
`writeRunSettings` 的原子写/失败清理不变。
证伪：若损坏文件在页面挂载后字节不变，或 entry 显示“设置 · 未读取”，本判断不成立。

## 复现

```sh
SET=runtime/e2e-operator/project/runs/_run-settings.json
printf '{"v":1,"pace":"slow",' > "$SET"
# 在 dev GUI 打开该 workspace 的会话并刷新页面
cat "$SET"     # -> 默认对象，pace auto, locale zh
```

页面入口：打开任意使用该 workspace 的会话，读 composer 的推演设置按钮文本；Observed
`设置 · 自动`，Expected `设置 · 未读取`（或明确提示文件损坏且不写回）。

## 本该红的检查

`tests/lib/run/run-settings.spec.mjs` 测了合法/缺失/corrupt 的写入校验，但没有一条
“corrupt 文件读取必须可区分且不得被自动覆盖”；`tests/contracts/cockpit-settings-client.spec.mjs`
测了入口在 read failure 时的 fallback，但宿主 `readRunSettings` 把 read failure 变成了
default，客户端 fixture 里的 read failure 永远不会在真实宿主发生。检查面停在
“corrupt 不 500”，没覆盖“corrupt 不被静默重写”。

## 修复编组

- 编组: cluster
- 共同契约: a present file that cannot be used is a read failure, not an absence or a default; no automatic write may replace it.
- 同组: BUG-195-null-brief-reported-missing
- 不并组: BUG-197 (the host row already carries the error; the client drops it — a different rule instance); BUG-192/198 (path containment, not attribution); BUG-186 (archived brief-domain predecessor of the same principle)
- 落地顺序: 1/1（一个 change：`read-failure-attribution`）

## 修好判据

- 永久回归: `tests/lib/run/run-settings.spec.mjs` :: `an unreadable settings file is not replaced by defaults`
- 附加判据: `tests/contracts/cockpit-settings-client.spec.mjs` :: `the entry falls back after a corrupt read`
- 必须覆盖：损坏 JSON / 目录 / 不可读文件读取返回可区分错误；页面挂载后文件字节不变；
  entry 显示 fallback；合法缺失文件仍 `设置 · 自动`；合法写入仍成功。
- boundary: 不存在文件、合法文件、字段级 normalize、locale handoff 成功路径、失败写清理均不变。

## 红绿证据

- 先红: `f8f40316` 的 `node --test --test-name-pattern="an unreadable settings file is not replaced by defaults" tests/lib/run/run-settings.spec.mjs`：`Missing expected exception: a present but unparsable file is a read failure, not an empty file`——`readRunSettings` 把截断 JSON 折成默认值，settings GET 仍 200。
- 后绿: 同一用例 PASS；settings/brief/cockpit 七个 suite 137/137；`pnpm test` 全 lane 除两条
  release-record 用例外绿（重切 `c5a41d64` 后全绿）；`build:client` 重建 `client.js`。 settings GET 对损坏文件返回 500 `settings-unreadable`，页面 entry 显示 `设置 · 未读取` 且不发 POST（新增客户端用例）。
- 变异: `pnpm backlog:prove-red BUG-194-corrupt-settings-overwrite` 在下面的反向补丁上 RED
  （`not ok 1 - an unreadable settings file is not replaced by defaults`），HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/lib/run-settings.mjs b/packages/bizsim-pack/src/lib/run-settings.mjs
index 6fc3a8cf..a4c51e4c 100644
--- a/packages/bizsim-pack/src/lib/run-settings.mjs
+++ b/packages/bizsim-pack/src/lib/run-settings.mjs
@@ -180,23 +180,6 @@ export function readRunSettingsResult(workspace) {
   const file = runSettingsPath(workspace);
-  let text;
   try {
-    text = fs.readFileSync(file, 'utf8');
-  } catch (error) {
-    if (error.code === 'ENOENT') return { ok: true, absent: true, settings: defaultRunSettings() };
-    return {
-      ok: false,
-      absent: false,
-      code: 'settings-unreadable',
-      error: `settings file ${file} is unreadable: ${error.message}`,
-    };
-  }
-  try {
-    return { ok: true, absent: false, settings: normalizeRunSettings(JSON.parse(text)) };
-  } catch (error) {
-    return {
-      ok: false,
-      absent: false,
-      code: 'settings-unreadable',
-      error: `settings file ${file} is not valid JSON: ${error.message}`,
-    };
+    return { ok: true, absent: false, settings: normalizeRunSettings(JSON.parse(fs.readFileSync(file, 'utf8'))) };
+  } catch {
+    return { ok: true, absent: true, settings: defaultRunSettings() };
   }
```

## 修复关联

- 读 owner: `packages/bizsim-pack/src/lib/run-settings.mjs`（`readRunSettingsResult`：
  缺失 = 默认 + `absent`；可读 = settings；存在但不可读/不可解析 = `ok:false` +
  `settings-unreadable`。`readRunSettings` 对不可读抛错，不再折成默认值）
- route: `packages/bizsim-pack/src/cockpit/routes.mjs`（GET 回 500 `settings-unreadable`；
  POST 仍是显式保存，可用结果读到的 locale 保留，读不到就用请求/default）
- 写路径: `writeRunSettings` 经结果读 locale；`resolveDeliveryLanguage` 读失败回退 `zh`
- 客户端: `packages/bizsim-pack/src/client/settings.mjs`（失败读不写回，`persisted` 保持 null）、
  `packages/bizsim-pack/src/client/surfaces/settings.mjs`（`settingsEntryLabel`：error 优先于空快照）、
  `packages/bizsim-pack/src/client/client.js`（`pnpm build:client`）
- change: `read-failure-attribution`
- 本地证据: `runtime/e2e-quality/run-settings.backup.json`（gitignored）
