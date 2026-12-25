---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-rule-enforcement-truth
family: static-gate-syntactic-proxy
---

# BUG-1186: charterDetectorRows: last Detector line wins and a ### N. invariant overwrites the previous detector (gate stays green)

## 症状

§1 是 prose-only detector，接着一个 `### 2. Two`（三个 # 的编号 heading）带 `pnpm verify`：
`rows: [{"n":"1","enforced":true,"refs":["pnpm verify"]}]`，gate errors `[]`——§1 的 prose-only
detector 被擦掉，且只产生一行。另一个变体：同一 invariant 有两条 `**Detector:**` 时后一条覆盖前一条，
只留最后一条 refs。

```text
rows: [{"n":"1","enforced":true,"refs":["pnpm verify"]}]
gate errors: []
```

## 根因

`checks/gates/charter-detectors.ts` 的 `current.refs = extractRefs(line)…` 是赋值而非累积；
heading 匹配只认 `^##\s+(\d+)\.\s+`，`### 2.` 既不匹配也不 close 前一个 invariant，于是当前 row 没关，
新 Detector 行改写旧 row。

owner: `checks/gates/charter-detectors.ts`（`charterDetectorRows`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/rule-enforcement/f4-h3-merge.ts
```

## 本该红的检查

测试套件每个 invariant 只放一个 `## N.` + 一条 Detector 行。

## 修复编组

- 编组: cluster
- 共同契约: Rule-to-enforcer truth: exemption locks validate types/owners/local dates, the complexity gate checks its own allowlist shape, and charter detectors keep per-invariant no/ref state structurally.
- 同组: BUG-1185, BUG-1186, BUG-1187, BUG-1188, BUG-1189, BUG-1190, BUG-1191, BUG-1192
- 类别: static-gate-syntactic-proxy
- 第几轮: 2
- 升格: input-space-matrix
- 升格资产: tests/checks/gates/round8-rule-enforcement.test.ts

## 修好判据

- 永久回归: 待修复时补 —— `### N.` 与第二条 Detector 行不得吞掉前一个 invariant 的检测。
- 保持绿色: 单个 `## N.` + 单 Detector 的正常行不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `checks/gates/charter-detectors.ts`
- 来源：Round 8 rule-enforcement hunter。
