---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-eval-report-truth
family: path-identity-noncanonical
---

# BUG-1133: eval reports in one directory share transcripts/, so a later run overwrites an earlier report's transcripts

## 症状

同一个目录里写两份报告（`--out .../base.json` 后 `--out .../cand.json`，或 `report-a.json` / `report-b.json`）
时，两份报告用同一个 `transcripts/` 目录，且文件名只由 `<sanitized caseId>-trial-<n>.jsonl` 决定。
第二次运行会覆盖第一次的文件：读完 report A 的 transcript 路径拿到的是 B 的事件。report 行里记录的
相对路径在两次报告里完全相同。

```text
same transcripts dir: true …/transcript-collision/transcripts
baseline report transcript path: transcripts/c1-trial-1.jsonl
baseline transcript content now: {"type":"run","which":"candidate"}
```

期望：每份报告（run）的 transcript 路径唯一；report A 的行永远指向 A 的失败样本事件。

## 根因

`probes/eval/run.ts`：`transcriptsDir = path.join(path.dirname(outPath), 'transcripts')`，未按 run id / 报告名分目录；
`writeTrialTranscript` 的文件名只有 `<safe>-trial-<trialIndex+1>.jsonl`。默认 out 是 per-run 目录，但 `--out`
是文档化选项，baseline/candidate 同目录正是 compare 工作流。`run.ts` 写进两份报告的是同一个相对 `transcript` 路径。
边界：默认 run 目录、或单份报告目录不受影响。

owner: `probes/eval/run.ts`（`transcriptsDir` 与 `writeTrialTranscript` 的命名）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
node --import tsx runtime/bughunt/eval-stats/repro-transcripts.mts
# same transcripts dir: true …
# baseline report transcript path: transcripts/c1-trial-1.jsonl
# baseline transcript content now: {"type":"run","which":"candidate"}
```

（复现脚本 import 真实 `writeTrialTranscript`，模拟同一目录两次 `--out` 写入。）

## 本该红的检查

assertion face：`eval-runner.test.ts` 只在一个全新 temp 目录写一份 transcript，没有两份报告同目录的测试，
也没有 transcript 唯一性/归属校验。

## 修复编组

- 编组: cluster
- 共同契约: Eval report comparison must fail closed on malformed or duplicate report input, count trials through the canonical turn classifier, keep transcripts scoped to their report, and judge model families from prefixed ids.
- 同组: BUG-1130, BUG-1131, BUG-1132, BUG-1133, BUG-1134, BUG-1135, BUG-1137, BUG-1136
- 类别: path-identity-noncanonical
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/round8-eval-report-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 同目录两份报告的 transcript 路径不同且各自内容不被覆盖。
- 保持绿色: 默认 out 路径与相对 transcript 路径仍可读。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/run.ts`（`transcriptsDir` / `writeTrialTranscript`）
- 来源：Round 8 eval-stats hunter。
