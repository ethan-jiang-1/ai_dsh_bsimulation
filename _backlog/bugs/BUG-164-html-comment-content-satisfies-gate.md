---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
---

# BUG-164: HTML comments satisfy required sections and tables

## 症状

把 BASIS 的 `## Basis Items` 表、sources 的 `## Coverage` 表、scenarios 的
`## Scenario matrix`、FINAL 的 Evidence map、ASSESSMENT 的 `## Core conclusion`
或 frame 的 objective 整段放进 `<!-- ... -->` 注释里，gate 仍然 `ok:true`。人
在 rendered Markdown 里看不到这些内容，AI/审阅者却会以为 section 已填。R37 的
`hasSectionContent` 只跳过了“整行单行注释”，table/section body 解析并没有跳过
HTML 注释。

## 根因

[md.mjs](../../packages/bizsim-pack/src/lib/md.mjs) 的 `docOf`/`sectionBody`/
`sectionTable` 只处理 fenced code，不剥离 HTML comment 区间；
[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的 grammar 也
把注释里的 heading/table 当正文。owner：
`packages/bizsim-pack/src/lib/md.mjs` + `document.mjs`。boundary：真正的可见
table/section 仍绿；fenced code 里的伪 table 仍不是内容；注释**不能**满足 required
content；注释里的重复 heading 也不应触发 G8（见观察）。证伪：注释内容让 gate 红，
这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/parsers/probe-gates.mjs`，结果在
`.../parsers/gate-results.json`：

- `C1-basis-table-in-comment` → basis ok:true
- `C3-sources-coverage-in-comment` → sources ok:true
- `C4-scenario-matrix-in-comment` → scenario ok:true
- `C5-final-evidence-map-in-comment` → final ok:true
- `C7-assessment-core-conclusion-comment` → assessment ok:true
- `N1-final-open-gaps-comment` → final ok:true
- `N3-frame-objective-comment` → frame ok:true

同一探针里，注释里的 duplicate heading/header 反而触发 G8/G16（C2/C6），说明
parser 既读注释又不一致地读。

## 本该红的检查

required section/table 的“可见内容”契约。R37 的 `hasSectionContent` 已经用
`HTML_COMMENT` 处理单行注释；table/section body 解析没有同步；
[grammar-corpus.spec.mjs](../../tests/lib/gates/grammar-corpus.spec.mjs) 没有
comment-only 的 required table 用例。

## 修复编组

- 编组: cluster
- 共同契约: the document grammar sees only visible structure — HTML comment regions are invisible, a required `##` section is matched at its level, a level-1 heading ends a level-2 section, and an escaped pipe is content.
- 同组: BUG-175-h1-does-not-end-section, BUG-176-escaped-pipe-cell-corrupted, BUG-182-comment-heading-steals-section, BUG-183-heading-level-ignored
- 不并组: BUG-165..167 是 run protocol（另一 change）；本组是 `document.mjs`/`md.mjs` 的可见结构与 splitRow。

## 修好判据

- 永久回归: `tests/lib/gates/grammar-corpus.spec.mjs` :: `HTML comments cannot satisfy required content`
  同时保持可见 table/section、fenced code 排除、单行注释、注释内 heading 的
  现有行为（后者应一并修）。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/md.mjs` +
`packages/bizsim-pack/src/lib/document.mjs`。同类位置：
[BUG-142](../_archive/bugs/BUG-142-current-md-partial-derived-check.md) 的 CURRENT 派生只查 phase 是另一个 parser 缺口；
修复者应先统一 comment/fence 的“可见文本”定义。
