---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-rule-enforcement-truth
family: static-gate-syntactic-proxy
---

# BUG-1190: A combined Owner / Detector line is rejected because its Owner doc link is counted as a detector ref

## 症状

`- **Owner / Detector:** <doc link docs/reference/spec-trace.md> + \`checks/gates/demo.ts\`` →
refs 含 `docs/reference/spec-trace.md|doc|false` → 报
`… point at Markdown docs, not executable detectors…`。matcher 明确接受 `Owner / Detector`
（919c0b38 前 §4/§17 的形状）。

## 根因

matcher 用 `[^*]*Detector[^*]*`，随后 `extractRefs(line)` 把 Owner 那半的 link 也当 detector ref
（`charter-detectors.ts`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f5-combined-owner-detector.ts
```

## 本该红的检查

doc-link 测试只测 Detector-only 行；没有 combined-line 用例。

## 修复编组

- 编组: cluster
- 共同契约: Rule-to-enforcer truth: exemption locks validate types/owners/local dates, the complexity gate checks its own allowlist shape, and charter detectors keep per-invariant no/ref state structurally.
- 同组: BUG-1185, BUG-1186, BUG-1187, BUG-1188, BUG-1189, BUG-1190, BUG-1191, BUG-1192
- 类别: static-gate-syntactic-proxy
- 第几轮: 2
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-rule-enforcement.test.ts

## 修好判据

- 永久回归: 待修复时补 —— combined Owner/Detector 行的 Owner doc link 不得被当 detector。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/charter-detectors.ts`
- 来源：Round 8 rule-enforcement hunter。
