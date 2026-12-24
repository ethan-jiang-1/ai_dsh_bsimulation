---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-eval-report-truth
family: unanchored-string-match
---

# BUG-1134: Bedrock-style model ids bypass the same-family judge guard (anthropic.claude is not anthropic)

## 症状

subject `anthropic/claude-sonnet-4-2026` 与 judge `bedrock/anthropic.claude-3-5-sonnet-20240620-v1:0`
是同一 Anthropic 家族，但 `normalizeModelFamily` 返回 `anthropic` vs `anthropic.claude`，
`validateEvalManifest` 返回 `{ ok: true, errors: [] }`：

```text
families: anthropic vs anthropic.claude
{ ok: true, errors: [] }
```

`openspec/policies/agent-eval-and-harness.md` 要求 judge「a pinned cross-family model
(never same-family self-grading)」。同家族自评被放行。

## 根因

`probes/eval/stats.ts` 的 `CLOUD_PREFIX_RE` 会剥掉 `bedrock/`，随后 family 检测只匹配以
`claude` / `gpt-` 等**开头**的 id；Bedrock 形如 `anthropic.claude-...`，落到 `clean.split(/[-:]/)[0]`
→ `anthropic.claude`。`meta.llama...` 等同样。前缀表里明明有 `bedrock`，形状却未处理。
边界：`anthropic/claude-…` 与 `openrouter/anthropic/claude-…` 仍判同家族；不同家族不受影响。

owner: `probes/eval/stats.ts`（`normalizeModelFamily` / `validateEvalManifest`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx -e '
import { validateEvalManifest, normalizeModelFamily } from "./probes/eval/stats.ts"
const subject = "anthropic/claude-sonnet-4-2026"
const judge = "bedrock/anthropic.claude-3-5-sonnet-20240620-v1:0"
console.log(normalizeModelFamily(subject), normalizeModelFamily(judge))
console.log(validateEvalManifest({ modelSnapshotId: subject, packDigest: "a".repeat(64),
  evalSetSha: "b".repeat(64), cacheEnabled: false, repeat: 3,
  judge: { enabled: true, modelSnapshotId: judge, calibrated: true } }))
'
# actual: anthropic anthropic.claude ; { ok: true, errors: [] }
```

## 本该红的检查

assertion face：manifest 测试只用了 `anthropic/claude-…` 与 `openrouter/deepseek/…` 形 id，
没有 Bedrock/AWS 形（`bedrock/anthropic.claude-…`）的用例。

## 修复编组

- 编组: cluster
- 共同契约: Eval report comparison must fail closed on malformed or duplicate report input, count trials through the canonical turn classifier, keep transcripts scoped to their report, and judge model families from prefixed ids.
- 同组: BUG-1130, BUG-1131, BUG-1132, BUG-1133, BUG-1134, BUG-1135, BUG-1137, BUG-1136
- 类别: unanchored-string-match
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/round8-eval-report-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— `bedrock/anthropic.claude-…` 与 `anthropic/claude-…` 判同家族并被拒。
- 保持绿色: 已识别的同家族拒绝与跨家族通过不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/stats.ts`（`normalizeModelFamily` / `validateEvalManifest`）
- `openspec/policies/agent-eval-and-harness.md`（never same-family self-grading）
- 来源：Round 8 eval-stats hunter。
