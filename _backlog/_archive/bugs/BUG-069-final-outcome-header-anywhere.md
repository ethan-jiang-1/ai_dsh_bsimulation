---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-document-header-identity
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-069 RED then GREEN; carried BUG-072 RED/GREEN; pnpm test 1206, verify:fast PASS.
---

# BUG-069: final gate 从任意位置读 outcome_kind，不要求在顶部

## 症状

final gate 从**任意位置**读取 `- outcome_kind:`；把顶部的行删掉、在
`## Open gaps` 里写同一行，gate 仍 PASS：

```text
top-level outcome line removed
## Open gaps

- outcome_kind: adopted

checkFinal(run) => { ok: true, errors: [] }
```

FINAL 没有把 outcome 作为文档头字段声明，但 gate 认为它“carries”。

## 根因

`packages/bizsim-pack/src/lib/gates/final.mjs` 用 `headerValue(text,'outcome_kind')`；
`md.mjs` 的 `headerValue` 对全文做 `^\s*-\s*outcome_kind:` 匹配，不限定在
文档头的 identity block。

## 复现

```sh
# 复制一个 closed v9/v11 run；删掉 FINAL.md 顶部 `- outcome_kind: ...`；
# 在 ## Open gaps 中加 `- outcome_kind: adopted`；
# node -e "import('.../final.mjs').then(m=>console.log(m.checkFinal(run)))"
# => ok:true
```


## 本该红的检查

final 测试只造“missing/mismatched outcome” header，没有“header 移到正文”的
负例；`headerValue` 的 anywhere 语义没有边界测试。

## 修好判据

- 永久回归: tests/lib/gates/artifact-gates.spec.mjs :: outcome_kind must be in the top identity block, not a section body
- 只解析第一个 `##` 之前的 header 行（或显式 identity block）；正文里的
  `- outcome_kind` 不算；缺失/不匹配仍失败。
- 保持现有合法 FINAL 通过。

## 红绿证据

- 先红: `node --test --test-name-pattern="outcome_kind must be in the top identity block, not a section body" tests/lib/gates/artifact-gates.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-069-final-outcome-header-anywhere`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/final.mjs a/packages/bizsim-pack/src/lib/gates/final.mjs
index 3728073..e00c8bb 100644
--- b/packages/bizsim-pack/src/lib/gates/final.mjs
+++ a/packages/bizsim-pack/src/lib/gates/final.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { hasDecisionTypeAt, latestDecision } from '../ledger.mjs';
 import { exists, read } from '../read.mjs';
-import { sectionBody, sectionTable, topHeaderValue } from '../md.mjs';
+import { headerValue, sectionBody, sectionTable } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { briefDigest, readBrief, readRegion, regionDigest } from '../brief.mjs';
 
@@ -132,7 +132,7 @@ export function checkFinal(runDir) {
 
   if (v5) {
     const expected = disposition ? OUTCOME[disposition.option] : null;
-    const outcome = topHeaderValue(text, 'outcome_kind');
+    const outcome = headerValue(text, 'outcome_kind');
     if (!expected) {
       // The missing H2 row is reported below; do not duplicate the error here.
     } else if (!outcome) {
```

## 修复关联

- fix: `2026-11-14-document-header-identity`（同域 bug 共享一个 fix change）。
- oracle：`openspec/specs/decision-brief/spec.md:75-91`（outcome_kind 与 disposition
  的派生）；模板 `FINAL.template.md` 顶部字段。
- 落地: `packages/bizsim-pack/src/lib/gates/final.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
