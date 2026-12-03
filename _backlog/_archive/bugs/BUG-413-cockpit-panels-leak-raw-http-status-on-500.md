---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-ui-state-routing-and-bilingual-copy
review: agent
reviewed: 2026-12-03
reviewer: subagent:631155ee-b3b3-4daa-a18f-a6a36a94fcec
review_note: C7b cockpit-ui-state-routing-and-bilingual-copy verified on 30a41ea0: 170/170 client tests + 126/126 bilingual tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-413: ProcessTab, SettingsTab, and Cases hub display raw English HTTP 500 strings bypassing cockpit-client.spec.mjs regex

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。

## 症状

在真实 Chrome CDP 注入 HTTP 500 故障时，对比 `Brief`（合规显示 `"暂时读不到这个案件，请稍后重试"`），以下 3 个面板直接把原始英文 HTTP 状态码打印到界面：
1. **`ProcessTab`**（`detail=process` 500）：`"暂时读不到过程: process HTTP 500"`
2. **`SettingsTab`**（`GET /bizsim/run-settings` 500）：裸英文 `"settings HTTP 500"`（中文界面连中文前缀都没有）
3. **`Cases` hub**（`POST /bizsim/cases` 500）：`"暂时读不到案件: cases HTTP 500"`

测试盲区：`tests/contracts/cockpit-client.spec.mjs:566-574`（`"the cockpit panels never print an HTTP status or a raw error body"`）正则仅检查 `projection HTTP` 与 `'brief.error') + (`，漏掉其余三个面板。

预期行为出处：`docs/architecture/cockpit-copy.md` 规则 1、`packages/bizsim-pack/src/client/store.mjs:153`（"the status is diagnosis, not copy"）、`tests/contracts/cockpit-client.spec.mjs:566`。

## 根因

- **trigger**：`GET /bizsim/projection?detail=process`、`GET /bizsim/run-settings` 或 `POST /bizsim/cases` 返回 HTTP 500。
- **mechanism**：`surfaces/process.mjs`、`surfaces/settings.mjs` 与 `surfaces/cases.mjs` 将 store 内部诊断字段 `detail.error` / `view.error`（`process HTTP 500`、`settings HTTP 500`、`cases HTTP 500`）直接拼接或原样渲染到用户可见错误框，而 `cockpit-client.spec.mjs` 守卫正则仅覆盖了 `projection HTTP` 与 `brief.error`。
- **symptom**：用户界面在 500 故障时直接打印原始英文 `process HTTP 500` / `settings HTTP 500` / `cases HTTP 500`。
- **boundary**：内部 hook 状态（`useProcess`/`useCases`/`useSettings` 的 `error` 字段）保留诊断信息，用户界面统一只渲染双语字典错误文案（`process.error`、`settings.error`、`cases.error`）。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave5-error-injection.mjs
# 实际：processLeaksHttpStatus=true, settingsLeaksHttpStatus=true, casesLeaksHttpStatus=true
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave5-error-injection.json`。

## 本该红的检查

- `tests/contracts/cockpit-client.spec.mjs:566` 守卫正则过窄，仅守住了 `projection HTTP` 而放行了 `process HTTP`/`settings HTTP`/`cases HTTP`。

## 修复编组

- 编组: cluster
- 共同契约: 客户端所有 UI 视图状态路由（`projectionState`/`legacy`）、双语词典完整度与错误文案本地化均以唯一协议枚举与统一分类器为源（Family F9b）
- 同组: BUG-352, BUG-372, BUG-411, BUG-413, BUG-414
- 不并组: BUG-407/408/409/410/412（C7a：客户端异步生命周期与缓存隔离，已归档）

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: ProcessTab, SettingsTab, and Cases never render raw HTTP 500 strings on server failure

## 红绿证据

- 先红: `node --test --test-name-pattern="ProcessTab, SettingsTab, and Cases never render raw HTTP 500 strings on server failure" tests/contracts/cockpit-client.spec.mjs` -> FAIL (`ProcessTab (zh) leaked HTTP status: ... process HTTP 500`)
- 后绿: 同一命令 -> pass (1/1); 客户端契约 170/170 pass
- 变异: `pnpm backlog:prove-red BUG-413-cockpit-panels-leak-raw-http-status-on-500`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/process.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/process.mjs
@@ -63,3 +63,3 @@
       } else if (!d) {
-        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error'));
+        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error') + (detail.error ? ': ' + detail.error : ''));
       } else {
```

## 修复关联

- 修复 change：`cockpit-ui-state-routing-and-bilingual-copy`
- 落地系统路径：`packages/bizsim-pack/src/client/surfaces/process.mjs`、`packages/bizsim-pack/src/client/surfaces/settings.mjs`、`packages/bizsim-pack/src/client/surfaces/cases.mjs`、`packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-client.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`ProcessTab`/`SettingsTab`/`Cases` 统一渲染本地化词典错误文案而不向用户拼接内部 HTTP 诊断字符串，并拓宽 `cockpit-client.spec.mjs` 守卫正则。
