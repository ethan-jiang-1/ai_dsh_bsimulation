---
status: 已修
opened: 2026-11-22
severity: P2
fix: case-row-error-visibility
review: agent
reviewed: 2026-11-22
reviewer: subagent:871ebcbb-5c1f-4c15-bc30-a64c5db0d866
review_note: backlog:prove-red BUG-197-malformed-case-card-hides-error RED then GREEN; REVIEW PASS (subagent 871ebcbb): localized card state in both locales, raw diagnostic as a detail, Open disabled and the closure guarded, readable rows unchanged, client.js byte-identical to a rebuild. Nits recorded: the detail is title-only (keyboard), new key copy covered by key symmetry.
---

# BUG-197: A malformed case card hides its read error and offers Open

## 症状

一个 run 的 `state.json` 是截断 JSON（`{`），`/bizsim/cases` 的 row 已经带
`error: "Expected property name or '}' in JSON at position 1..."`，但案件卡完全忽略这个
字段：

```text
project
case-bad-state
—
—
未就绪
会话未挂接
打开
```

卡片看起来像一个还没开始的正常案件（phase/时间都是 `—`），没有任何“这个案件读不了”的
提示。点「打开」才暴露：

```text
打开失败: cannot read /.../case-bad-state/state.json:
Expected property name or '}' in JSON at position 1 (line 1 column 2)
```

错误信息还包含宿主机绝对路径和原始 JSON 解析文本。`readCases` 的设计是
“degrades one bad bundle as a row and never throws”，row 的 `error` 是给 UI 的诊断；
页面把它丢掉，只留下一个会失败的 Open 按钮。

## 根因

触发：run 的 `state.json` 不可解析，`readCase` 捕获 `readState` 错误，返回
`{ isRun: true, phase: null, ready: readinessOf(...), error: <message> }`。
机制：`packages/bizsim-pack/src/cockpit/cases.mjs` 正确保留 `error`；客户端
`packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `CaseCard` 只渲染
phase/readiness/session/pending，不渲染 `row.error`，也不因 error 禁用/改写 Open。
`openSelected` 随后调用 `session/enter`；`sessionOwnerOf` 重新读同一个 state 并抛错，
route 返回 400，客户端把原始 message 作为 `cases.openFailed` 展示。
owner：`packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `CaseCard`（以及
`openSelected` 对 error 行的处理）。
boundary：正常的 ready/legacy/not-ready 卡片不变；错误行必须显示一个人类可读的错误
（不泄露绝对路径也可以接受），并且 Open 不应把唯一错误信号推迟到点击之后；
`readCases` 的 row 形状不变（其它消费者仍可用 `error`）。
证伪：若 malformed 卡片在列表里就显示读失败，或 Open 不再产生原始路径错误，本判断不成立。

## 复现

```sh
cp -R runtime/e2e-operator/project/runs/case-intake \
  runtime/e2e-operator/project/runs/case-bad-state
printf '{' > runtime/e2e-operator/project/runs/case-bad-state/state.json
# 在 dev GUI 的「案件」页刷新，找到 case-bad-state
```

Observed：卡片 `— / — / 未就绪 / 会话未挂接 / 打开`；Open 后显示
`打开失败: cannot read ... JSON ...`。
Expected：卡片在列表里就显示“state.json 读不了”的状态/错误行，Open 被禁用或改成
“修复后重试”，原始路径/解析错误只作为诊断而不是唯一提示。

路由证据：

```text
POST /bizsim/cases {paths:["<workspace>"]}
row: { "path": ".../case-bad-state", "isRun": true, "phase": null,
       "ready": "not_ready", "error": "Expected property name or '}' ..." }
```

## 本该红的检查

`tests/lib/cockpit/cockpit-cases.e2e.mjs` 有“malformed row keeps an error”的宿主断言，
但 `tests/contracts/cockpit-client.spec.mjs` 的 CaseCard 契约没有“row.error 必须渲染”
的断言；`tests/lib/cockpit/cockpit-cases.e2e.mjs` 不经过客户端。检查面停在“route 不
throw”，没有覆盖“客户端把 error 显示出来”。

## 修复编组

- 编组: solo
- 共同契约: a case row's read error is part of the card's visible state; a card with an unreadable bundle is not a normal unstarted case.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `a malformed case row renders its error and does not offer a failing open`
  （fixture 用 row.error）；同时保持 normal/legacy/not-ready 卡片不变。
- boundary: `readCases` 的 row 形状/`error` 字段不变；合法案件 Open 仍工作；错误行 Open
  不得产生原始绝对路径文本作为唯一提示。

## 红绿证据

- 先红: `f27efdf2` 的
  `node --test --test-name-pattern="a malformed case row renders its error and does not offer a failing open" tests/contracts/cockpit-client.spec.mjs`：
  `the card names the read failure`——坏 row 渲染成普通未开始卡片（`— / — / 未就绪`），Open 可用。
- 后绿: 同一用例 PASS；client+cockpit 六个 suite 124/124；`pnpm test` 全 lane 除两条
  release-record 用例外绿（重切后全绿）；`build:client` 重建 `client.js`。
- 变异: `pnpm backlog:prove-red BUG-197-malformed-case-card-hides-error` 在下面的反向补丁上
  RED（`not ok 1 - a malformed case row renders its error and does not offer a failing open`），
  HEAD 上 GREEN。
- 反向补丁（`surfaces/cases.mjs` 的错误分支及其在 `client.js` 的生成副本）：

```diff
diff --git a/packages/bizsim-pack/src/client/client.js b/packages/bizsim-pack/src/client/client.js
index 1ec96b2d..22f906e4 100644
--- a/packages/bizsim-pack/src/client/client.js
+++ b/packages/bizsim-pack/src/client/client.js
@@ -2182,18 +2182,2 @@ function CaseCard(props) {
       var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
-      // A row whose bundle cannot be read is its own state, not an unstarted
-      // case: name the failure and refuse an Open that is known to fail.
-      if (row.error) {
-        return React.createElement('div', { className: 'bsim-case' },
-          React.createElement('div', { className: 'bsim-case-head' },
-            React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
-            React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
-          React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, tr(t, 'cases.unreadableHint')),
-          React.createElement('div', { className: 'bsim-case-meta' },
-            React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
-            React.createElement('button', {
-              type: 'button',
-              disabled: true,
-              className: 'bsim-button',
-            }, tr(t, 'cases.open'))));
-      }
       return React.createElement('div', { className: 'bsim-case' },
diff --git a/packages/bizsim-pack/src/client/surfaces/cases.mjs b/packages/bizsim-pack/src/client/surfaces/cases.mjs
index 33282a8b..9dbc77d4 100644
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -17,18 +17,2 @@ export function CaseCard(props) {
       var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
-      // A row whose bundle cannot be read is its own state, not an unstarted
-      // case: name the failure and refuse an Open that is known to fail.
-      if (row.error) {
-        return React.createElement('div', { className: 'bsim-case' },
-          React.createElement('div', { className: 'bsim-case-head' },
-            React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
-            React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
-          React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, tr(t, 'cases.unreadableHint')),
-          React.createElement('div', { className: 'bsim-case-meta' },
-            React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
-            React.createElement('button', {
-              type: 'button',
-              disabled: true,
-              className: 'bsim-button',
-            }, tr(t, 'cases.open'))));
-      }
       return React.createElement('div', { className: 'bsim-case' },
```

## 修复关联

- owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseCard` 的 `row.error` 分支：
  `cases.unreadable` 标签 + `cases.unreadableHint` 行，原始解析文本只进 `title`；Open 禁用，
  且 `Cases` 传给卡片的 `open` 闭包在 error 行短路）
- 文案: `packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs`
  （`cases.unreadable` / `cases.unreadableHint`，同 change 双语）
- 生成物: `packages/bizsim-pack/src/client/client.js`（`pnpm build:client`）
- 宿主行不变: `packages/bizsim-pack/src/cockpit/cases.mjs` 的 `readCase` 仍返回 `error`，本 change 只消费它
- 契约: `tests/contracts/cockpit-client.spec.mjs`（card 用例）；`openspec/specs/cockpit/spec.md`
  “An unreadable case row is named on its card”
- change: `case-row-error-visibility`
- 本地证据: `runtime/e2e-quality/shots/bad-state-card.png`（gitignored）
