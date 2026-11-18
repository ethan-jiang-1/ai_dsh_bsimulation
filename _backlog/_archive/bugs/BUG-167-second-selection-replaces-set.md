---
status: 已修
opened: 2026-11-19
severity: P2
fix: run-protocol-integrity-2
review: agent
reviewed: 2026-11-19
reviewer: subagent:b04026e0-9b6b-410f-8467-8c685c9cab10
review_note: backlog:prove-red BUG-167-second-selection-replaces-set RED then GREEN (its own named regression, minimal patch)
---

# BUG-167: a single candidate selection replaces the H1 comparison set without a PLAN revision

## 症状

H1 用 `--candidates C1,C2` 确认 set 后，再发一条
`candidate_selection --candidate C9` 仍 exit 0，`active_candidate=C9`，
`comparison_round` 不变，ledger 追加第二条 select row。直接读模块：
`comparisonSet(runDir) = ['C9']`，PEV gate 把 C1/C2 标为 superseded。H1 已确认
的 set 被单条选择静默替换，PR revision/prior-set guard 没有触发。

## 根因

[ledger.mjs](../../packages/bizsim-pack/src/lib/ledger.mjs) 的 prior-set/
revision guard 只在 `--candidates` 分支；`--candidate` 分支只检查目录存在，
随后通用 `else if (candidate !== 'none') next.active_candidate = candidate`
把槽位改掉（其它 decision type 带 `--candidate` 也会）。owner：
`packages/bizsim-pack/src/lib/ledger.mjs`。boundary：H1 单条选择（没有 set）
仍可；真正 owner PLAN revision 后的第二次 set 仍可；没有 revision 的第二次
set/membership 应拒绝且不写 row。证伪：C9 选择被拒绝，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/run-protocol/probe-h2-outside-set.mjs`
的前半段（`out-h2-outside-set.txt`）：C1,C2 set → exit 0；`--candidate C9` →
exit 0，active C9，round 1；`comparisonSet` = C9。

## 本该红的检查

run-protocol 的 “a second set answer not opened by an owner PLAN revision”、
“A retry changes membership”、finite candidate decisions。现有
[comparison-set.e2e.mjs](../../tests/lib/run/comparison-set.e2e.mjs) 只用
`--candidates` 复答，没有单条选择后 set 的序列。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/run/comparison-set.e2e.mjs` :: `a single selection cannot replace a confirmed set`
  同时保持第一轮单条选择、owner revision 后的第二次 set、其它 decision type。

## 红绿证据

- 先红: `node --test --test-name-pattern="a single selection cannot replace a confirmed set" tests/lib/run/comparison-set.e2e.mjs` -> 见下方先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-167-second-selection-replaces-set`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/ledger.mjs a/packages/bizsim-pack/src/lib/ledger.mjs
index adb8a9e..e1c5e0e 100644
--- b/packages/bizsim-pack/src/lib/ledger.mjs
+++ a/packages/bizsim-pack/src/lib/ledger.mjs
@@ -203,12 +203,6 @@ export function appendDecision(runDir, { type, option, candidate = 'none', candi
         }
         effectiveCandidate = ids.join(',');
       } else if (option === 'select' && candidate !== 'none') {
-        // A confirmed set is the H1 fact; one selection may pick a member, but a
-        // candidate outside the set would silently replace it (BUG-167).
-        const members = comparisonSet(runDir);
-        if (members && !members.includes(candidate)) {
-          throw new Error('a single selection cannot replace the confirmed comparison set; record a PLAN revision and reconfirm the set');
-        }
         if (!/^[A-Za-z0-9._-]+$/.test(candidate)) throw new Error(`invalid candidate id: ${candidate}`);
         const dir = path.join(runDir, 'candidates', candidate);
         if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
```

## 修复关联

fixed by `run-protocol-integrity-2`；owner `packages/bizsim-pack/src/lib/ledger.mjs`，回归在 `tests/lib/run/comparison-set.e2e.mjs`。`ledger` 的 `--candidate` 分支在已确认 set 外拒绝；不含 rerun/state。
