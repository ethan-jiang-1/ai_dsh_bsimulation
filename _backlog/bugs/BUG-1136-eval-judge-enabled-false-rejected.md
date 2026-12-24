---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1136: validateEvalManifest rejects judge:{enabled:false} as an enabled uncalibrated judge

## 症状

显式禁用的 judge block（`judge: { enabled: false }`）被当成启用：报
`judge.modelSnapshotId is required when judge is enabled` 与
`uncalibrated LLM judge cannot gate an eval run`；完全省略 `judge` 则 `ok:true`。

```text
no judge: { ok: true, errors: [] }
judge disabled: { ok: false, errors: [ 'judge.modelSnapshotId is required when judge is enabled',
                                       'uncalibrated LLM judge cannot gate an eval run (calibrated: true required)' ] }
```

## 根因

`probes/eval/stats.ts` 的 `validateEvalManifest` 只判 `if (cfg.judge)`（对象真值），从不读
`judge.enabled`；接口 `EvalJudgeManifest` 却声明了 `enabled?: unknown`。`enabled:false` 且无 model 是合法形状。
边界：`enabled:true` 且带 model/calibrated 的 manifest 不受影响。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx -e '
import { validateEvalManifest } from "./probes/eval/stats.ts"
const valid:any = { modelSnapshotId:"deepseek-v4-flash-20260401", packDigest:"a".repeat(64),
  evalSetSha:"b".repeat(64), cacheEnabled:false, repeat:3 }
console.log(validateEvalManifest({...valid, judge:{enabled:false}}))
'
# actual: ok:false, 两条 judge 错误
```

## 本该红的检查

assertion face：manifest 测试只用 `enabled:true`；没有 `enabled:false` 的用例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— `judge:{enabled:false}` 与省略 judge 同判 ok:true。
- 保持绿色: `enabled:true` 的 model/calibration 检查不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/stats.ts`（`validateEvalManifest` / `EvalJudgeManifest`）
- 来源：Round 8 eval-stats hunter。
