---
status: 已修
opened: 2026-11-23
severity: P2
fix: session-log-non-object-rows
review: agent
reviewed: 2026-11-24
reviewer: subagent:5f2574cb-ab62-4033-ab15-096ebd0443d4
review_note: pnpm backlog:prove-red BUG-241-session-log-crashes-on-non-object-jsonl-row: RED -> GREEN; subagent:5f2574cb PASS
---

# BUG-241: session-log-crashes-on-non-object-jsonl-row

## 症状

当 DSH session JSONL 日志中包含任意合法 JSON 但非对象的行（例如 `null`、`123`、`"text"`、`[]`）时，`forEachSessionEvent` 不会将其计入 `skipped` 跳过，而是直接传给 visitor 回调，导致 `summarizeSessionLog`、`sessionTimeline` 和 `findSessionEvent` 全部抛出 `TypeError: Cannot read properties of null (reading 'type')`。这违反 `openspec/specs/run-protocol/spec.md#L907-L915` 的单适配器流式解析契约，以及 `session-log.mjs` 对损坏行计数跳过（`skippedLines`）的既有契约（见 `tests/lib/evidence/session-log.spec.mjs:45-66`，其中 `firstSessionEvent` 虽在 `try/catch` 中跳过了 `null`，但流式扫描器未做同等保护）。结果一旦日志中有一行 `null`，`bsim trace` 与 `bsim check --gate trace` 全部以 `TypeError` 失败，且 `findWorkspaceSessions`（`trace.mjs`）静默吞异常导致 `--orphans` 丢失该 session。

实测输出：
- 向 `session.v4.jsonl` 中加入一行 `null` 后：
  - `summarizeSessionLog(log)` -> `TypeError: Cannot read properties of null (reading 'type')`
  - `sessionTimeline(log)` -> `TypeError: Cannot read properties of null (reading 'type')`
  - `findSessionEvent(log, (ev) => ev.type === 'turn/end')` -> `TypeError: Cannot read properties of null (reading 'type')`

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: `session.v3/v4.jsonl`（或 `.zstd`）中某一行能被 `JSON.parse` 解析，但结果不是非数组对象（如 `null`、原始值或数组）。
- **mechanism**: `packages/bizsim-pack/src/lib/session-log.mjs` 的 `forEachSessionEvent` 仅捕获 `JSON.parse` 抛出的语法错误以累加 `skipped += 1`，解析成功后不校验 `!event || typeof event !== 'object' || Array.isArray(event)` 就直接递增 `count += 1` 并调用 `visit(event)`。所有消费方（`summarizeSessionLog`、`sessionTimeline`、`findSessionEvent` predicate）默认 `event` 是对象并读取 `event.type`，当场抛出未捕获 `TypeError`。
- **owner**: `packages/bizsim-pack/src/lib/session-log.mjs` 中的 `forEachSessionEvent`（及 `firstSessionEvent` 的一致性）。
- **boundary**: 所有由正常 `{ type: ... }` 事件组成的 `v3`/`v4` 与 `.zstd` 日志行为保持完全不变；语法损坏的 JSONL 行与非对象 JSON 行均统一计入 `skipped`（`skippedLines`）并安全跳过。
- **falsifier**: 在 `forEachSessionEvent` 解析出 `event` 后检查 `if (!event || typeof event !== 'object' || Array.isArray(event)) { skipped += 1; continue; }`，重新运行同一 repro 时三个函数均正常完成，且 `summary.skippedLines === 1`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { summarizeSessionLog, sessionTimeline } from './packages/bizsim-pack/src/lib/session-log.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug241-'));
try {
  const log = path.join(tmp, 'session.v4.jsonl');
  fs.writeFileSync(log, '{"type":"session","cwd":"/tmp/ws","agentPreset":"lead"}\nnull\n{"type":"turn/end"}\n');
  console.log(summarizeSessionLog(log));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：抛出 `TypeError: Cannot read properties of null (reading 'type')`。

## 本该红的检查

- **断言 / 混沌矩阵面**：`tests/lib/evidence/session-log.spec.mjs` 仅构造了语法错误行 `{not json`，未构造 `null` / 标量 / 数组等“合法 JSON 但非对象事件”的 JSONL 行来覆盖 `forEachSessionEvent` 消费方。

## 修复编组

- 编组: solo
- 不并组: BUG-236: different module/contract (`calc`/`research`/`case-export` CLI object JSON readers)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log.spec.mjs` :: `skips non-object JSONL rows such as null, scalars, and arrays without crashing`
- boundary: `tests/lib/evidence/session-log.spec.mjs`、`trace.spec.mjs`、`trace-run.spec.mjs` 全部原有测试保持绿色。

## 红绿证据

- 先红: `node --test --test-name-pattern="skips non-object JSONL rows such as null, scalars, and arrays without crashing" tests/lib/evidence/session-log.spec.mjs` -> fail (`TypeError: Cannot read properties of null (reading 'type')`)
- 后绿: `node --test tests/lib/evidence/session-log.spec.mjs tests/lib/evidence/trace.spec.mjs tests/lib/evidence/trace-run.spec.mjs` (full `tests/lib/evidence/*.spec.mjs`: 55/55) -> pass
- 变异: `pnpm backlog:prove-red BUG-241-session-log-crashes-on-non-object-jsonl-row`

```diff
diff --git b/packages/bizsim-pack/src/lib/session-log.mjs a/packages/bizsim-pack/src/lib/session-log.mjs
index 33d7a08b..25724836 100644
--- b/packages/bizsim-pack/src/lib/session-log.mjs
+++ a/packages/bizsim-pack/src/lib/session-log.mjs
@@ -144,10 +144,6 @@ export function forEachSessionEvent(logPath, visit) {
         skipped += 1;
         continue;
       }
-      if (!event || typeof event !== 'object' || Array.isArray(event)) {
-        skipped += 1;
-        continue;
-      }
       count += 1;
       if (visit(event) === false) {
         stopped = true;
@@ -213,9 +209,7 @@ function firstSessionEvent(text) {
     if (!line.trim()) continue;
     try {
       const event = JSON.parse(line);
-      if (event && typeof event === 'object' && !Array.isArray(event) && String(event.type ?? '') === 'session') {
-        return event;
-      }
+      if (String(event.type ?? '') === 'session') return event;
     } catch {
       /* skip unreadable lines; the header is the first well-formed session row */
     }
```

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.mjs` (`forEachSessionEvent`, `firstSessionEvent`, `summarizeSessionLog`, `sessionTimeline`)
- `packages/bizsim-pack/src/lib/trace.mjs` (`findWorkspaceSessions`)
- `tests/lib/evidence/session-log.spec.mjs`
