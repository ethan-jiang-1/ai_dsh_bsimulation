---
status: 已修
opened: 2026-11-12
severity: P2
fix: posture-single-table
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Duplicate Run posture table fails the frame gate and compass; frame/navigation tests, pnpm test 1080 pass, verify:fast PASS
---

# BUG-019: frame gate 忽略第二张 Run posture 表

## 症状

一个合法的 v11 `frame/GOAL.md` 后面追加第二张 `## Run posture` 表，第二张写非法
枚举（`family: platform`、`evidence: magic`、`output: slide_deck`），
`bsim check --gate frame` 仍然 **PASS**：

```json
{ "ok": true, "errors": [] }
```

`parsePosture` / `sectionTable` 只读第一张表，第二张完全不被看见。规范要求
「一个 `## Run posture` 表 / exactly one row each」；现在一个 frame 可以携带互相
矛盾的 posture 而 gate 不红。

## 根因

- [`sectionTable`](../../packages/bizsim-pack/src/lib/md.mjs#L24) 找到第一个
  `## <heading>` 后只收集紧邻的表格，不检查是否还有第二个同名 heading。
- [`parsePosture`](../../packages/bizsim-pack/src/lib/posture.mjs#L30) 直接信任
  `sectionTable`，不检测重复 section。
- `postureSummary` 也读同一函数，所以 compass 会显示第一张表的值，掩盖第二张。

## 复现

```sh
node runtime/tmp/explore/round2-posture.mjs
# {"ok": true, "errors": []}
```

脚本用 `freshRun` + `confirmFrame` 生成合法 v11 frame，再追加第二张非法表，调用
`runGate(runDir, 'frame')`。

## 修好判据

- `parsePosture` 在发现第二个 `## Run posture` heading 时返回 error（例如
  `## Run posture appears more than once`），gate 红；compass 显示 `none`。
- 只有一张表时行为不变；表格缺失/枚举/derived note 的既有 negative cases 不变。
- 测试：合法一张表 PASS；两张表（第二张合法或非法）FAIL；`CURRENT.md` 不采用
  第二张的值。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: posture-single-table`（已归档，2026-11-13；review: agent）。修复：
`parsePosture` 先数 `## Run posture` heading，出现第二张即返回
`## Run posture appears more than once`；`frame` gate 红、compass 显示 `none`；
单表与 v10 行为不变。证据：`tests/lib/gates/frame-binding.test.mjs :: a duplicate
posture table fails the frame gate`、
`tests/lib/state/navigation.test.mjs :: a duplicate posture table shows none in the
compass`；change 记录 `pnpm test 1080 pass / verify:fast PASS`。来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) R1-X5 / R2-X5。
