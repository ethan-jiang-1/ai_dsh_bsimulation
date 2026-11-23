---
status: 已修
opened: 2026-11-23
severity: P1
fix: publish-receipt-audit
review: agent
reviewed: 2026-11-23
reviewer: subagent:009f11b2-0ff7-4776-8238-64bc4d3bb5af
review_note: backlog:prove-red BUG-240 RED then GREEN; subagent review PASS
---

# BUG-240: publish-reads-receipt-before-containment-check

## 症状

当 `logs/present.jsonl` 为目录（`EISDIR`）、无读权限（`EACCES`）或指向 case 外部的符号链接（`G18`）时，`publishRun` / `bsim publish` 直接在 `fail(...)` 之前抛出未捕获的原始错误，**未向 `logs/checks.md` 写入任何 `publish | FAIL` 审计行**，也完全绕过了已有的 `findReceiptContainmentError` 错误包装，违反 `CHARTER.md`（§5 Every failure leaves an artifact）与 `openspec/specs/run-gates/spec.md#L172-L175`（Publishing requires a present record）。

实测输出：
- 当 `logs/present.jsonl` 为空目录时：`publishRun(runDir)` 抛出 `Error: EISDIR: illegal operation on a directory, read`，且 `logs/checks.md` 无变化（`auditRowWritten: false`）。
- 当 `logs/present.jsonl` 为指向 case 外的符号链接时：`publishRun(runDir)` 直接抛出裸 `GrammarError: G18: ...`，同样 `auditRowWritten: false`，没有触发 `fail(runDir, \`${receiptContainment.message} (cannot publish from receipt at ...)\`)`。

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: 在 `closed` / `closed_unpublished`、已有合法 `deliverables/FINAL.md` 与 `session_id` 的 run 中，`logs/present.jsonl` 是目录、不可读文件或越界 symlink，运行 `bsim publish`（`publishRun`）。
- **mechanism**: `packages/bizsim-pack/src/lib/publish.mjs` 在调用 `findReceiptContainmentError(runDir, state.session_id)` 之前、且没有任何 `try/catch` 包裹的情况下，先行调用 `findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md')`。`findPresentReceipt` -> `readPresentReceipts` 直接调用 `files.read('logs/present.jsonl')` 并立刻抛出 `EISDIR` / `GrammarError`，导致后面 `findReceiptContainmentError` 内部的 `try/catch` 与 `publish.mjs` 的 `fail(runDir, ...)`（负责往 `logs/checks.md` 追加 `publish FAIL` 记录并统一格式化错误消息）根本来不及执行。
- **owner**: `packages/bizsim-pack/src/lib/publish.mjs` 中的 `publishRun`，以及 `packages/bizsim-pack/src/lib/present-receipt.mjs` 中的 `findPresentReceipt` / `findReceiptContainmentError`。
- **boundary**: 当 `logs/present.jsonl` 不存在时（纯 log 发布场景），`publishRun` 仍必须走 session log 验证并通过；当 `logs/present.jsonl` 为有效 JSONL 收据且可与 log 对账（或 log 不可用时作为 receipt-only 证据）时，正常发布行为必须不受影响。
- **falsifier**: 在 `publishRun` 中将 `findReceiptContainmentError` 提到 `findPresentReceipt` 之前执行，并对 `findPresentReceipt` 可能抛出的可读性/I/O 错误统一走 `fail(runDir, ...)`；重跑上述两个 repro，`publishRun` 均以受控错误失败且 `logs/checks.md` 新增 `publish | FAIL` 审计行。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';
import { publishRun } from './packages/bizsim-pack/src/lib/publish.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug240-'));
try {
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');
  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const stFile = path.join(runDir, 'state.json');
  const st = JSON.parse(fs.readFileSync(stFile, 'utf8'));
  st.phase = 'closed';
  st.status = 'closed_unpublished';
  st.session_id = 'session-1';
  fs.writeFileSync(stFile, JSON.stringify(st, null, 2));
  fs.writeFileSync(path.join(runDir, 'deliverables', 'FINAL.md'), '# FINAL\n');
  fs.mkdirSync(path.join(runDir, 'logs', 'present.jsonl'));
  const before = fs.readFileSync(path.join(runDir, 'logs', 'checks.md'), 'utf8');
  let errMsg = null;
  try { await publishRun(runDir); } catch (e) { errMsg = `${e.name}: ${e.message}`; }
  const after = fs.readFileSync(path.join(runDir, 'logs', 'checks.md'), 'utf8');
  console.log({ errMsg, auditRowWritten: after !== before });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`errMsg: 'Error: EISDIR: illegal operation on a directory, read'`，`auditRowWritten: false`。

## 本该红的检查

- **入口 / 混沌矩阵面**：`tests/lib/evidence/present-receipt.spec.mjs` 单独测试了越界 symlink，且 `tests/lib/gates/adversarial-matrix.spec.mjs` 覆盖了 `logs/present.jsonl`，但未端到端通过 `publishRun` 断言在 `logs/present.jsonl` 出现 `EISDIR` 或 `G18` 时 `logs/checks.md` 必须写入 `publish FAIL` 审计行。

## 修复编组

- 编组: solo
- 不并组: BUG-239: different module/contract (`mutateState` compass/state split); BUG-237: different module (`digest.mjs`)

## 修好判据

- 永久回归: `tests/lib/evidence/present-receipt.spec.mjs` :: `publishRun logs a FAIL audit row and names receipt when present.jsonl is EISDIR or escapes case`
- boundary: 正常 log-only、receipt-only 与已有 `present-receipt.spec.mjs` 全部用例保持通过。

## 红绿证据

- 先红: `node --test --test-name-pattern="publishRun logs a FAIL audit row and names receipt when present.jsonl is EISDIR or escapes case" tests/lib/evidence/present-receipt.spec.mjs` -> fail (`checks.md` unmodified)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-240-publish-reads-receipt-before-containment-check`

```diff
diff --git b/packages/bizsim-pack/src/lib/publish.mjs a/packages/bizsim-pack/src/lib/publish.mjs
index c73dc5a9..ffa0247e 100644
--- b/packages/bizsim-pack/src/lib/publish.mjs
+++ a/packages/bizsim-pack/src/lib/publish.mjs
@@ -148,17 +148,12 @@ export function publishRun(runDir) {
     fail(runDir, 'cannot publish: session_id not linked; run bsim session <run> --id <sessionId>');
   }
 
-  const receiptFile = receiptPath(runDir);
+  const receipt = findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md');
   const receiptContainment = findReceiptContainmentError(runDir, state.session_id);
+  const receiptFile = receiptPath(runDir);
   if (receiptContainment) {
     fail(runDir, `${receiptContainment.message} (cannot publish from receipt at ${receiptFile})`);
   }
-  let receipt;
-  try {
-    receipt = findPresentReceipt(runDir, state.session_id, 'deliverables/FINAL.md');
-  } catch (error) {
-    fail(runDir, `receipt file at ${receiptFile} is unreadable: ${error.message}`);
-  }
   const lookup = describeSessionLookup(state.session_id);
 
   // A readable log is the evidence; a receipt only has to corroborate it.
```

## 修复关联

- 修复变更：`publish-receipt-audit`
- `packages/bizsim-pack/src/lib/publish.mjs` (`publishRun`, `fail`)
- `packages/bizsim-pack/src/lib/present-receipt.mjs` (`findPresentReceipt`, `findReceiptContainmentError`, `readPresentReceipts`)
- `tests/lib/evidence/present-receipt.spec.mjs`
