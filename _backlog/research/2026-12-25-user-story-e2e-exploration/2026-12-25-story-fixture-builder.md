---
topic: e2e-quality
intent: 第一轮 6 个当前 pack fixture 的可重复生成方式（避免下一轮再手工造）
---

# 当前 pack Story fixture 生成器（可重复入口）

第一轮在 `runtime/story-2026-12-25/build-fixtures.ts`（gitignored）里用 `tests/helpers/run.ts` 的
bundle builders 通过真实 CLI 生成 6 个 0.7.3 / schema 12 fixture：

- `case-story-quick-reviewed`、`case-story-quick-closed`
- `case-story-decision-reviewed`、`case-story-decision-closed`
- `case-story-blocked`（`bsim block` 后再 `bsim decide --type block_disposition --option block`）
- `case-story-draft`（`bsim init` only）

生成命令（在仓库根，`DSH_HOME` 用 sandbox home）：

```sh
export DSH_HOME=$PWD/runtime/workspaces/e2e-sandbox/home
pnpm exec tsx runtime/story-2026-12-25/build-fixtures.ts
```

核心步骤（可抄进任意临时脚本）：

```ts
import { bsim, seedReviewed, advanceViaCli, writePanel, writePevLane, syncEvidenceHeaders, writeCandidate, writeFinal } from './tests/helpers/run.ts'
// init: bsim(['init','--workspace', WS, '--slug', slug, '--bp', BP, '--type', 'decision_review'])
// quick reviewed: seedReviewed(runDir); advanceViaCli(runDir, ['framed','basis','simulated','reviewed'])
// decision reviewed: 前一步后 writePanel(runDir); writePevLane(runDir,'pev/a',1,'pass'); syncEvidenceHeaders(runDir); advanceViaCli(runDir,['reviewed'])
// closed: writeCandidate(runDir,'C1') → bsim decide candidate_selection select → writePevLane(...,'candidates/C1/pev/c',1,'pass')
//         → advanceViaCli(['candidates','validated']) → decide candidate_disposition adopt → writeFinal → advanceViaCli(['closed'])
```

注意：fixture 生成后 pack 身份 digest 若变（改过 `packages/bizsim-pack/src/**`），先 `bsim accept-pack <run>`；
`probes/e2e/journey.ts` 现在会在运行前用 `fixture-freshness.ts` 拒绝 mismatch 的 fixture 并提示重建。
第一轮探针脚本（`runtime/story-2026-12-25/probe-*.ts`）是过程便利，不是证据；证据坐标见 `2026-12-25-evidence.md`。
