---
status: 已修
opened: 2026-11-12
severity: P2
fix: settings-file-integrity
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Malformed settings payload refused before write; failed rename cleans temp; route/writer tests, pnpm test 1080 pass, verify:fast PASS
---

# BUG-029: 设置 POST 缺 settings 时静默重置全部设置

## 症状

对已有的 `_run-settings.json`（例如 `pace: fast`）发一个只带 workspace 的 POST：

```json
{ "workspace": "<project>" }
```

路由返回 **200**，文件被重写成默认 `auto/auto/auto`。`settings: null`、数组或
字符串同样会 200 并重置。用户/客户端只要漏传 `settings`，三个设置就被静默清空，
没有错误、没有警告。

## 根因

[`runSettingsRoute`](../../packages/bizsim-pack/src/cockpit/routes.mjs#L235)：

```js
send(res, 200, { settings: writeRunSettings(workspace, payload.settings ?? {}) });
```

- 缺 `settings` / `null` 被折成 `{}`；
- `writeRunSettings` 把 `{}` normalize 成全部默认值并原子写入；
- route 没有校验 `payload.settings` 必须是对象。

## 复现

```sh
node runtime/tmp/explore/round2-route.mjs
# R2-8 missing settings POST: reset to defaults with 200 — before=fast after=auto
# R2-9 null settings POST: reset to defaults with 200
```

脚本先用 `{ pace: 'fast' }` 写一次，再发 `{ workspace }` / `{ workspace, settings: null }`，
读回都是 `auto`。

## 修好判据

- `POST /bizsim/run-settings` 要求 `payload.settings` 是普通对象；缺失、`null`、数组、
  字符串一律 400，错误可读，文件不变。
- 正常三组设置、locale-only（如果仍支持）与现有测试保持兼容；若选择「部分合并」，
  必须逐字段测试，不能靠 `?? {}`。
- 负例：`{workspace}`、`{workspace, settings:null}`、`{workspace, settings:[]}`
  都不改文件；`{workspace, settings:{pace:'fast'}}` 的成功路径不变。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: settings-file-integrity`（已归档，2026-11-13；review: agent）。修复：`POST
/bizsim/run-settings` 在 `settings` 不是普通对象时返回 400
`invalid-settings-payload`，不进入写入、不改变原文件；原子写失败时返回 400、保留
旧文件并删除 `.tmp`。证据：
`tests/lib/cockpit/cockpit-cases.test.mjs :: a malformed settings payload is refused
without changing the file`、`tests/lib/cockpit/run-settings.test.mjs :: a failed
atomic write leaves no temporary file`。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) R2-X1。
