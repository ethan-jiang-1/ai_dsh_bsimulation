---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-045: 同一 heading 下第二张 Run posture 表被接受

## 症状

v11 frame 在同一个 `## Run posture` heading 下有两张表时，`bsim check --gate frame`
仍然 PASS：

```text
parseErrors: []
frameOk: true
frameErrors: []
compassPosture: family=underwriting, evidence=bp_only, output=brief
```

`parsePosture` 只数 `## Run posture` heading；`sectionTable` 只读第一张连续表，第二张
被忽略。

## 根因

- `packages/bizsim-pack/src/lib/posture.mjs:34-42`：只处理 `headings > 1`，即第二个
  **heading**；同一 heading 下的第二张表不计数。
- `packages/bizsim-pack/src/lib/md.mjs:24-45`：`sectionTable` 找到第一个 heading 后
  只收集连续 `|` 行，遇到第二张表前的空行/正文就停止，第二张表永远不被校验。

## 复现

```sh
node runtime/tmp/explore/audit-server/01-posture-duplicate-table.mjs
# {"parseErrors":[],"frameOk":true,"frameErrors":[],"compassPosture":"..."}
```

## 本该红的检查

`tests/lib/gates/frame-binding.spec.mjs:148-163` 只构造第二个 `## Run posture`
heading；`tests/lib/gates/posture.spec.mjs` 也没有“同 heading 两张表”的用例。

## 修好判据

- 永久回归: `tests/lib/gates/frame-binding.spec.mjs` ::
  `a second posture table under one heading fails the frame gate`（断言
  `Run posture appears more than once`/第二张表，且 compass `posture: none`）。
- `parsePosture` 在 `## Run posture` section 内检测第二张表（连续表计数或扫描 section
  中所有 table 起点），命中即 `present:true, rows:[], errors:[...]`。
- 保持“无表 v10 不报错”的 legacy 行为。

## 修复关联

- 期望 `fix: direct`（posture parser + 一个负例）。
- oracle：`openspec/specs/run-protocol/spec.md:1325-1330`（exactly one table；second
  heading or table SHALL fail）、`:1354-1358`（duplicate table → frame fail,
  CURRENT.md posture none）。
- 证据（2026-11-14，direct）: `tests/lib/gates/frame-binding.spec.mjs` :: a second posture table under one heading fails the frame gate 先红后绿；`pnpm test` 全lane通过。
