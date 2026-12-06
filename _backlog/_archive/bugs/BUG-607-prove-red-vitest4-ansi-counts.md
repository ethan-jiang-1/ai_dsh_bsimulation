---
status: 已修
opened: 2026-12-06
severity: P2
fix: test-and-probe-determinism
family: harness-probe-determinism
review: agent
reviewed: 2026-12-07
reviewer: subagent:ebec4b1d-c3ed-418e-bb1a-153317c1d970
review_note: backlog:prove-red BUG-607-prove-red-vitest4-ansi-counts RED then GREEN; 5/5 prove-red.test.mjs PASS; subagent:ebec4b1d PASS on a4ddcb51
---

# BUG-607: tools/backlog/prove-red.mjs vitestCounts misparses Vitest 4 ANSI-colored Tests summary as 0 passed

## 症状

- **契约要求**：`docs/engineering/testing.md` 规定 `pnpm backlog:prove-red` 必须支持 `*.vitest.ts` 永久回归并准确识别 GREEN 阶段已执行的通过用例数。
- **实际表现**：在 DSH `0.2.2-rc.5`（内置 Vitest `4.1.11`）上对 `tests/contracts/dsh-whole-client.vitest.ts` 卡片运行 `pnpm backlog:prove-red BUG-602-expert-tool-card-short-name-fallback` 时，RED 阶段通过、GREEN 阶段实际输出 `Tests  1 passed | 13 skipped (14)` 且退出码为 0，但 `prove-red` 误报 `vitest executed 0 passing tests` 并退出码 2。

## 根因

- **Trigger**：DSH `0.2.2` 的 Vitest `4.1.11` 在 stdout 的 `Tests` 汇总行中插入 ANSI SGR 颜色转义序列（如 `\x1b[2mTests \x1b[22m`）。
- **Mechanism**：`tools/backlog/prove-red.mjs` 中的 `vitestCounts(out)` 直接用 `/^\s*Tests\s+/` 匹配原始行而未剥离 ANSI 转义码，导致匹配不到 `Tests` 行并返回 `{ passed: 0, failed: 0, skipped: 0 }`。
- **Boundary**：无颜色纯文本 Vitest 汇总行（含既有 `matchesFailure` 单测）必须继续正常解析。
- **Falsifier**：向 `vitestCounts` 传入带 ANSI SGR 转义序列的 Vitest 4 汇总行，断言返回 `{ passed: 1, failed: 0, skipped: 13 }`；还原未剥离实现时必返 `{ passed: 0, failed: 0, skipped: 0 }`。

## 复现

1. 运行 `pnpm backlog:prove-red BUG-602-expert-tool-card-short-name-fallback`（指向 `tests/contracts/dsh-whole-client.vitest.ts`）；
2. 观察 Vitest 4 实际执行并输出 `Tests  1 passed | 13 skipped (14)`，但 `prove-red` 报错 `vitest executed 0 passing tests`。

## 本该红的检查

- **断言缺口**：`tests/checks/backlog/prove-red.test.mjs` 只用纯文本 mock 测试了 `matchesFailure`，未用带 ANSI 颜色码的 Vitest 4 汇总行测试 `vitestCounts`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-604-concurrency-e2e-fixed-sleep-lock-flake
- 同组: BUG-604-concurrency-e2e-fixed-sleep-lock-flake

## 修好判据

- 永久回归: `tests/checks/backlog/prove-red.test.mjs` :: `vitestCounts parses ANSI-colored Vitest 4 Tests summary lines`
- Boundary：无 ANSI 文本与真实 `pnpm backlog:prove-red BUG-602/603/606` 均稳定通过。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="vitestCounts parses ANSI-colored Vitest 4 Tests summary lines" tests/checks/backlog/prove-red.test.mjs` -> FAIL (`actual: { passed: 0, failed: 0, skipped: 0 }`)
- 后绿: 同一命令 -> PASS（1/1 matching test passed；整文件 `tests/checks/backlog/prove-red.test.mjs` 5/5 passed）
- 变异: `pnpm backlog:prove-red BUG-607-prove-red-vitest4-ansi-counts`（反向补丁见下）

```diff
diff --git a/tools/backlog/prove-red.mjs b/tools/backlog/prove-red.mjs
--- a/tools/backlog/prove-red.mjs
+++ b/tools/backlog/prove-red.mjs
@@ -91,11 +91,8 @@ function runTest(root, file, title) {
   return { ...run(spec.command, spec.args, root), kind: spec.kind };
 }
 
-const ANSI_SGR_RE = /\x1b\[[0-9;]*m/g;
-
 export function vitestCounts(out) {
-  const clean = String(out ?? '').replace(ANSI_SGR_RE, '');
-  const line = clean.split('\n').find((row) => /^\s*Tests\s+/.test(row)) ?? '';
+  const line = String(out ?? '').split('\n').find((row) => /^\s*Tests\s+/.test(row)) ?? '';
   const readCount = (label) => {
     const match = line.match(new RegExp(`(\\d+)\\s+${label}\\b`));
     return match ? Number(match[1]) : 0;
```

## 修复关联

- change: `test-and-probe-determinism`
- 落地路径：`tools/backlog/prove-red.mjs`、`tests/checks/backlog/prove-red.test.mjs`
- 同类扫描：`checks/test/run-whole-client.mjs` 直接继承退出码，不解析 ANSI 文本。
