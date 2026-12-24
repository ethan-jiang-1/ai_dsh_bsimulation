---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-eval-report-truth
family: path-identity-noncanonical
---

# BUG-1137: writeTrialTranscript sanitization collides distinct case ids (a b vs a_b) onto one file

## 症状

`writeTrialTranscript(dir, 'a b', 0, …)` 与 `writeTrialTranscript(dir, 'a_b', 0, …)` 都返回
`…/transcripts/a_b-trial-1.jsonl`，第二个静默覆盖第一个；第一份报告的行会指向第二案的事件。
`loadEvalCases` 只要求 `id === directoryName`，没有字符集限制，两种 id 都是合法 case 目录。

## 根因

`probes/eval/run.ts` 的 `writeTrialTranscript`：
`const safe = caseId.replace(/[^a-zA-Z0-9._-]/g, '_')` 不是单射；文件名
`<safe>-trial-<n>.jsonl` 无碰撞检查。路径穿越本身已被挡（`../weird case/id` → `.._weird_case_id`），
这是碰撞不是逃逸。边界：不含被替换字符的 id 不受影响。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
node --import tsx runtime/bughunt/eval-stats/repro-transcript-collide.mts
# same file: true …/a_b-trial-1.jsonl ; content: {"which":"case a_b"}
```

## 本该红的检查

assertion face：`eval-runner.test.ts` 只断言含分隔符的 id 留在目录内，没有两个 id 撞名的测试，
`loadEvalCases` 也不约束 slug 字符集。

## 修复编组

- 编组: cluster
- 共同契约: Eval report comparison must fail closed on malformed or duplicate report input, count trials through the canonical turn classifier, keep transcripts scoped to their report, and judge model families from prefixed ids.
- 同组: BUG-1130, BUG-1131, BUG-1132, BUG-1133, BUG-1134, BUG-1135, BUG-1137, BUG-1136
- 类别: path-identity-noncanonical
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/round8-eval-report-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 两个不同 case id 不得映射到同一 transcript 文件。
- 保持绿色: 含分隔符的 id 仍不逃出 transcripts 目录。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/run.ts`（`writeTrialTranscript`）
- `probes/eval/fixtures.ts`（`loadEvalCases` id 约束）
- 来源：Round 8 eval-stats hunter。
