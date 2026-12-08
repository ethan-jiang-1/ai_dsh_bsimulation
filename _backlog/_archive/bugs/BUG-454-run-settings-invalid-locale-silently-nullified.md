---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-route-guards-and-projections
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5acdaaf-7211-4da2-bf93-f43ed76e1aba
review_note: backlog:prove-red BUG-454-run-settings-invalid-locale-silently-nullified RED then GREEN; archived in 2026-12-04-fix-cockpit-route-guards-and-projections
---

# BUG-454: POST /bizsim/run-settings 传入非法 locale（如 fr）不返回 400，静默抹空为 null 并返回 200

## 症状

向 `POST /bizsim/run-settings` 提交非法枚举值（如 `pace: "turbo"` 或 `pace: "custom"` 缺 `pace_text`）时接口返回 `400` 校验错误与 `field` 字段；但提交非法语言 `settings.locale = "fr"` 时，接口不返回 `400`，而是直接将 `settings.locale` 静默抹空为 `null` 并返回 `200 OK`（覆盖写入工作区设置文件，丢失原有已选语言）。

## 根因

`packages/bizsim-pack/src/cockpit/routes.mjs` 与 `packages/bizsim-pack/src/lib/run-settings.mjs` 中 `writeRunSettings` 对 `pace`/`evidence`/`output` 执行严格白名单校验并抛出带 `code`/`field` 的错误，而对 `locale` / `language` 仅做了“合法值留下、其余转为 `null`”的容错规范化。trigger 为向 `POST /bizsim/run-settings` 传入 `zh`/`en`/`null` 之外的 `locale` 值，mechanism 为缺失明确写错误拒绝分支而回退为 `null`，symptom 为错误输入不仅不报错还销毁已有语言设定。Adjacent boundary：省略 `locale` 或传入 `null`/`""`（清除或未记录）及合法 `'zh'`/`'en'` 须照常 `200`；可通过提交 `{ locale: "fr" }` 对照 `{ pace: "turbo" }` 返回状态码证伪。

## 复现

```sh
# 向工作区 POST /bizsim/run-settings 提交：
# { "workspace": "<ws>", "settings": { "pace": "auto", "evidence": "auto", "output": "auto", "locale": "fr" } }
# 结果: HTTP 200，响应与落盘 settings.locale 变为 null
```

## 本该红的检查

`tests/` 仅测试了 `zh`/`en`/`null` 以及 `pace`/`evidence`/`output` 的非法值拒绝，未测试非法 `locale` 字符串被静默清空成 `200` 的路径。

## 修复编组

- 编组: cluster
- 共同契约: `cockpit/projection`（`POST /bizsim/run-settings` 等写路由校验）。
- 同组: BUG-452

## 修好判据

- 永久回归: tests/lib/cockpit/routes-adversarial.spec.mjs :: POST /bizsim/run-settings rejects invalid locale with 400 while allowing omitted, null, empty, zh, and en
- 边界保持绿色: `writeRunSettings` 库函数对直接调用者的容错行为及 `null`/`""`/`zh`/`en` 请求保持兼容。

## 红绿证据

- 先红: `node --test --test-name-pattern="POST /bizsim/run-settings rejects invalid locale with 400 while allowing omitted, null, empty, zh, and en" tests/lib/cockpit/routes-adversarial.spec.mjs` -> `AssertionError: 200 !== 400`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-454-run-settings-invalid-locale-silently-nullified`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -421,16 +421,4 @@
         });
         return;
       }
-      if ('locale' in payload.settings) {
-        const loc = payload.settings.locale;
-        if (loc !== null && loc !== undefined && loc !== ''
-          && (typeof loc !== 'string' || !LOCALE_VALUES.includes(loc.trim()))) {
-          send(res, 400, {
-            error: `unknown locale: ${String(loc)}`,
-            code: 'invalid-settings-value',
-            field: 'locale',
-          });
-          return;
-        }
-      }
       const workspace = workspaceOfRequest(ctx, url, payload, defaultWorkspaceConfig);
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-route-guards-and-projections/proposal.md`
- `packages/bizsim-pack/src/cockpit/routes.mjs`
- `tests/lib/cockpit/routes-adversarial.spec.mjs`
