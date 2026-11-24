---
status: 已修
opened: 2026-11-24
severity: P1
fix: sources-ledger-bp-binding
review: agent
reviewed: 2026-11-24
reviewer: subagent:920339b5-69d8-484c-ba3a-004f1ded4d68
review_note: backlog:prove-red BUG-253 RED then GREEN; reviewer 920339b5 APPROVE; Markdown SRC-1 BP binding added after review (f229eaca); egress+did-settlement 22/22
---

# BUG-253: sources-src1-bp-provenance-unverified

## 症状

`sources` 门禁对 `SRC-1`（BP 源）与 `state.bp_sha256` 之间的指纹联系完全没有校验，以下三种情况都返回 `PASS`：

1. 把 `basis/sources.json` 与 `BASIS.md ## Sources` 的 `SRC-1.sha256` 改成任意别的 64-hex（`'f'.repeat(64)`）→ `runGate(runDir, 'sources')` = `{ ok: true, errors: [] }`；
2. 把 `SRC-1.kind` 改成 `url`、`sha256` 改成 `not_available` → 仍然 `PASS`；
3. 把整个 ledger 的 `SRC-1` 改名为 `SRC-2`（`basis.json` 与 `BASIS.md` 同步改名，id 集合自洽）→ 仍然 `PASS`，`SRC-1` 根本不存在。

违反 `openspec/specs/simulation-basis/spec.md` 的 Requirement "Every Basis source has an id and a ledger" 与其 Scenario "The BP is the first source"（`#L61`、`#L73-L76`）：

- `The first ledger write SHALL seed SRC-1 for the BP`
- `WHEN the ledger is first written for a v2+ run THEN SRC-1 exists with kind: bp and sha256 equal to bp_sha256`

## 根因

- **trigger**：v2+ run 的 `basis/sources.json` 中 `SRC-1` 的 `kind` 不是 `bp`、`sha256` 不等于 `state.bp_sha256`，或整条 `SRC-1` 缺失（ledger 从 `SRC-2` 起编号）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/sources.mjs` 的 `checkLedger` 只做**相互独立**的字段校验 —— `KINDS.includes(source.kind)`、`sha256` 是 64-hex 或 `not_available`、`source_id` 唯一 —— 但从不读取 `state.bp_sha256`，也不要求 `SRC-1` 存在且为 `bp`。于是 ledger 自称的 BP 指纹与 run 冻结的 BP 指纹可以任意背离，门禁照样 PASS。
- **owner**：`packages/bizsim-pack/src/lib/gates/sources.mjs`（`checkLedger` / `checkSources`）。
- **boundary**：`SRC-1` 正确（`kind: bp`、`sha256 === state.bp_sha256`）时门禁必须继续 PASS；legacy run（无 `run_schema_version`）继续 `legacy: true` 跳过；`SRC-2..n` 的枚举、hash 形状、`secret` 拒绝、`## Sources`/`## Coverage`/`basis_refs`/D-ID 解析规则全部不变；`structure` 门禁对 `input/BP.md`/`input/BP.source.json`、`record` 门禁对 `RUN_RECORD.bp_sha256` 的既有校验不变。
- **falsifier**：`checkLedger` 读取 `readRunState(runDir).state.bp_sha256` 并要求 `SRC-1` 存在、`kind === 'bp'`、`sha256 === bp_sha256`（不符即报错）后，上述三种复现全部变成 `ok: false` 且错误名 `SRC-1` 与 `bp_sha256`。

同一族内相邻但独立的缺口（人类可读 `## Sources` 视图的枚举未校验）见 `BUG-256`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import { freshRun, writeBasis } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

const readJson = (d, r) => JSON.parse(fs.readFileSync(`${d}/${r}`, 'utf8'));
const writeJson = (d, r, v) => fs.writeFileSync(`${d}/${r}`, JSON.stringify(v, null, 2) + '\n');

// 1. SRC-1 sha256 与 state.bp_sha256 背离
{
  const d = freshRun({ type: 'quick_review' });
  writeBasis(d);
  const s = readJson(d, 'basis/sources.json');
  s.sources[0].sha256 = 'f'.repeat(64);
  writeJson(d, 'basis/sources.json', s);
  const md = fs.readFileSync(`${d}/basis/BASIS.md`, 'utf8').replace(/[a-f0-9]{64}/, 'f'.repeat(64));
  fs.writeFileSync(`${d}/basis/BASIS.md`, md);
  console.log('sha256 drift:', runGate(d, 'sources'));
}
// 2. SRC-1 变成 url
{
  const d = freshRun({ type: 'quick_review' });
  writeBasis(d);
  const s = readJson(d, 'basis/sources.json');
  s.sources[0].kind = 'url';
  s.sources[0].sha256 = 'not_available';
  writeJson(d, 'basis/sources.json', s);
  fs.writeFileSync(`${d}/basis/BASIS.md`,
    fs.readFileSync(`${d}/basis/BASIS.md`, 'utf8').replace('| SRC-1 | bp |', '| SRC-1 | url |'));
  console.log('kind drift:', runGate(d, 'sources'));
}
// 3. SRC-1 整个缺失
{
  const d = freshRun({ type: 'quick_review' });
  writeBasis(d);
  const s = readJson(d, 'basis/sources.json');
  s.sources[0].source_id = 'SRC-2';
  writeJson(d, 'basis/sources.json', s);
  fs.writeFileSync(`${d}/basis/BASIS.md`,
    fs.readFileSync(`${d}/basis/BASIS.md`, 'utf8').replaceAll('SRC-1', 'SRC-2'));
  const b = readJson(d, 'basis/basis.json');
  b.items[0].source_ref = 'SRC-2';
  writeJson(d, 'basis/basis.json', b);
  console.log('no SRC-1:', runGate(d, 'sources'));
}
EOF
```

实际观察：三种情况均输出 `{ gate: 'sources', name: 'sources', ok: true, errors: [] }`（`writeBasis` 基线同样 PASS，说明不是别的错误被掩盖）。

## 本该红的检查

`tests/lib/gates/sources.spec.mjs` 只覆盖了正向 ledger、未知 `source_ref`、以及 JSON 里的 `secret` 三个面，没有任何用例把 `SRC-1` 与 `state.bp_sha256` 对照。这条"指纹双写必须互相对齐"的检查面在仓库里本来有两份兄弟实现 —— `packages/bizsim-pack/src/lib/gates/structure.mjs` 校验 `input/BP.source.json sha256 does not match bp_sha256` 与 `input/BP.md does not match bp_sha256`，`packages/bizsim-pack/src/lib/gates/record.mjs` 校验 `RUN_RECORD.bp_sha256` —— `sources` 门禁是唯一漏掉的那份，所以 spec 写了 Scenario 却没有对应断言。

## 修复编组

- 编组: cluster
- 共同契约: `sources` 门禁必须校验 source ledger 的每一个声明值（而非只校验 JSON 的字段形状），包括 `SRC-1` 与 `state.bp_sha256` 的 BP 指纹联系，以及 `BASIS.md ## Sources` 视图的枚举与格式。
- 同组: `BUG-253`, `BUG-256`（primary: `BUG-253`）
- 不并组: `BUG-254`/`BUG-255`: different gate (`basis` 的 role/materiality/frame_ref 规则)

## 修好判据

- 永久回归: `tests/lib/gates/sources.spec.mjs` :: `SRC-1 is the BP: a drifted sha256, a non-bp kind, or an absent SRC-1 fails the sources gate`
- boundary: `tests/lib/gates/sources.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs`、`tests/cli/brief.e2e.mjs` 与 `tests/lib/method/research.e2e.mjs` 全部保持绿色；legacy run 仍报 `legacy: true`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="SRC-1 is the BP: a drifted sha256, a non-bp kind, or an absent SRC-1 fails the sources gate" tests/lib/gates/sources.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-253-sources-src1-bp-provenance-unverified`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/sources.mjs
+++ b/packages/bizsim-pack/src/lib/gates/sources.mjs
@@ -45,27 +45,7 @@
   }
 }
 
-/**
- * `SRC-1` is the BP: the ledger's own BP fingerprint must be the fingerprint the
- * run froze. Two views that agree with each other but not with `state.bp_sha256`
- * are still a drifted provenance chain.
- */
-function checkBpBinding(sources, state, errors) {
-  const bp = sources.find((source) => source && source.source_id === 'SRC-1');
-  if (!bp) {
-    errors.push('SRC-1 is missing: the BP is the first source');
-    return;
-  }
-  if (bp.kind !== 'bp') errors.push(`SRC-1 must be the BP source (kind bp), not "${bp.kind}"`);
-  const expected = typeof state?.bp_sha256 === 'string' ? state.bp_sha256 : '';
-  if (!expected) {
-    errors.push('state.bp_sha256 is missing; SRC-1 cannot be verified against the frozen BP');
-    return;
-  }
-  if (bp.sha256 !== expected) errors.push('SRC-1 sha256 does not match state.bp_sha256');
-}
-
-function checkLedger(runDir, errors, state) {
+function checkLedger(runDir, errors) {
   const data = readJson(runDir, 'basis/sources.json', errors, 'basis/sources.json');
   if (!data) return new Set();
   if (data.schema !== 1) errors.push('basis/sources.json schema must be 1');
@@ -92,11 +72,10 @@
     }
     checkSourceFields(errors, label, source, '');
   }
-  checkBpBinding(data.sources, state, errors);
   return ids;
 }
 
-function checkSourceTable(runDir, ids, errors, state) {
+function checkSourceTable(runDir, ids, errors) {
   const files = caseFiles(runDir);
   const file = path.join(runDir, 'basis/BASIS.md');
   if (!files.exists(file)) {
@@ -125,11 +104,6 @@
       }
     }
     const cell = (name) => (columns[name] >= 0 ? String(row[columns[name]] ?? '').trim() : '');
-    // The BP fingerprint is one value in two views: the Markdown row must carry
-    // the same `state.bp_sha256` the JSON ledger is bound to.
-    if (id === 'SRC-1' && typeof state?.bp_sha256 === 'string' && cell('sha256') !== state.bp_sha256) {
-      errors.push('SRC-1 ## Sources sha256 does not match state.bp_sha256');
-    }
     checkSourceFields(errors, id, {
       kind: cell('kind'),
       readiness: cell('readiness'),
@@ -233,8 +207,8 @@
     return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version' };
   }
   const errors = [];
-  const ids = checkLedger(runDir, errors, state);
-  checkSourceTable(runDir, ids, errors, state);
+  const ids = checkLedger(runDir, errors);
+  checkSourceTable(runDir, ids, errors);
   checkCoverage(runDir, errors);
   checkBasisRefs(runDir, ids, errors);
   checkDecisionRefs(runDir, ids, errors);
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/sources.mjs`（`checkLedger`, `checkSources`）
- `packages/bizsim-pack/src/lib/state.mjs`（`bp_sha256` 的权威来源）
- `packages/bizsim-pack/src/lib/gates/structure.mjs`（同一不变量已有的兄弟实现）
- `tests/lib/gates/sources.spec.mjs`
- fix change: 待开（建议 `sources-ledger-provenance`）
