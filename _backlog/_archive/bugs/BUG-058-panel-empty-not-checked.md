---
status: 已修
opened: 2026-11-14
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-058: panel gate 只查 PANEL.md 存在，不查 consensus/dissent

## 症状

`panel/PANEL.md` 是空文件时，panel gate 仍然 PASS：

```js
{ ok: true, errors: [] }
```

spec 要求 PANEL.md 报告 consensus、dissent、conditions、unanswered；空文件不应通过。

## 根因

`packages/bizsim-pack/src/lib/gates/panel.mjs` 的 `checkPanel` 只对
`panel/RUBRIC.md`、`panel/brief.md`、`panel/PANEL.md` 做 `exists` 检查，没有读
`PANEL.md` 内容；只有 `brief.md` 和 verdicts 被检查。

## 复现

```sh
node - <<'EOF'
// 建 panel/RUBRIC.md、合法的 panel/brief.md、3 个合法 verdict，
// panel/PANEL.md 写空，然后调用 checkPanel(run)
// => { ok: true, errors: [] }
EOF
```

## 本该红的检查

`tests/lib/gates/*panel*` 只测缺失 PANEL.md 和 verdict 结构；没有“PANEL.md 存在但
没有 consensus/dissent/conditions/unanswered”的负例。

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` ::
  `an empty PANEL.md fails the panel gate`（或 `PANEL.md without consensus/dissent`）。
- `checkPanel` 读取 PANEL.md，要求 consensus、dissent、conditions、unanswered 四类
  内容至少各有一个非占位行；空/只有标题/`TBD` 失败。
- 保持现有 RUBRIC/brief/verdict 检查。

## 修复关联

- 期望 `fix: direct`（panel gate 内容检查）。
- oracle：`openspec/specs/expert-panel/spec.md:68-72`。
- 证据（2026-11-14，direct）: `tests/lib/gates/artifact-gates.spec.mjs` :: an empty PANEL.md fails the panel gate 先红后绿；`pnpm test` 全lane通过。
