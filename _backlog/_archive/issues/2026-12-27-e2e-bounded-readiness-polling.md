---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:9403c6bb-e2cf-4e4a-88c9-58893342ff1e
review_note: AC1: probes/e2e/cdp-harness.ts (waitForCondition/WaitTimeoutError/catchWaitTimeout) and tests/checks/e2e/wait-for-condition.test.ts PASS (10/10 files, 60/60 tests); AC2: probes/e2e/session.ts, probes/e2e/page-replay.ts, and probes/e2e/cockpit-shot.ts replaced blind sleeps, removed 7 embedded TS annotations, once-guarded clicks, and narrowed timeout catches (verified by pnpm test:page ok:true runtime/e2e/dom/report.json); AC3: AGENTS.md 6909B (<7600B), pnpm test:docs PASS (159/0 skipped), pnpm probe:surface-audit clean, and pnpm verify --strict-warnings PASS (32 gates) runtime/reports/verify/2026-12-27T15-54-16-910Z.json
---

# Issue: e2e-bounded-readiness-polling

## 问题与期望结果

Audit #11 发现 `probes/e2e/{session,page-replay,cockpit-shot}.ts` 存在大量无条件盲睡（`sleep(300..3000)` 与 `setTimeout(800..1500)`），在慢机器上产生假红、在快机器上拖慢反馈，且 `probes/e2e/cockpit-shot.ts` 的 7 处 Chrome `evaluateText(\`...\`)` 纯 JS 字符串内误嵌了非法 TypeScript 注解（`const sleep = (ms: number): Promise<void> => ...`），在 V8 运行时必然报 `SyntaxError`；此外 Audit #5 nit 记录 `AGENTS.md` 为 `7820B`，贴近 `7900B` 上限。

期望：
- 在 `probes/e2e/cdp-harness.ts` 导出可复用的有界条件轮询 helper `waitForCondition`（默认 `pollMs: 50`、可诊断超时错误含 `label` / `timeoutMs` / 安全捕获的 `diagnostics?.()`、默认对 `check()` 抛错快速失败、显式 `retryOnThrow: true` 才重试）。
- 将 `probes/e2e/{session,page-replay,cockpit-shot}.ts` 中的盲睡替换为真实 DOM/状态就绪轮询（纯视觉动画沉降如确无 DOM 变化上限 `<= 100ms` 且附注释），并彻底移除 `cockpit-shot.ts` 内嵌 JS 字符串里的非法 TypeScript 类型注解。
- 新增 `tests/checks/e2e/wait-for-condition.test.ts`（含即时返回、延迟返回、超时诊断、throwing `diagnostics` 防掩盖、`check` 抛错语义、以及 `cockpit-shot.ts` 浏览器模板字符串零 TS 注解回归检查）。
- 将 `AGENTS.md` 从 `7820B` 精简至 `< 7600B`（保持 `<= 100` 行且完整保留所有链接、命令、必需规则词条）。

## 当前情况

- 基线提交 `5962a572`，`vendor/dsh` 干净。
- `probes/e2e/cockpit-shot.ts` 存在 7 处含 `ms: number` / `Promise<void>` 的内嵌 JS 字符串。

## 未决问题

无。

## 下一步

通过 `--no-spec` 变更 `e2e-bounded-readiness-polling` 落地，验证 `wait-for-condition.test.ts`、`pnpm test:page`、`pnpm test:docs`、`pnpm probe:surface-audit`、`pnpm verify --strict-warnings` 后送交独立评审并归档。

## 方案与取舍

- 在 `cdp-harness.ts` 提供唯一 `waitForCondition` 原语，避免各 probe 重复实现轮询与超时格式化。
- 不删减 `AGENTS.md` 的任何安全/运行/隔离规则词条，仅压缩冗余措辞至 `< 7600B`。

## OpenSpec 落点

- capability: none: E2E probe readiness polling & root doc budget (`seam: tooling`)
- 入口: `probes/e2e/cdp-harness.ts`, `probes/e2e/session.ts`, `probes/e2e/page-replay.ts`, `probes/e2e/cockpit-shot.ts`, `AGENTS.md`
- 看到: 各 E2E probe 通过 `waitForCondition` 轮询真实 DOM/状态就绪并在超时时给出带诊断上下文的报错；`cockpit-shot.ts` 浏览器字符串无 TS 类型注解；`AGENTS.md` `< 7600B`。
- 反例: `cockpit-shot.ts` 若重新混入 `: number` / `: Promise<void>` 或 `waitForCondition` 吞掉超时/被抛错的 `diagnostics` 掩盖，单测必红。
- 证据面: `tests/checks/e2e/wait-for-condition.test.ts`, `pnpm test:page`, `pnpm test:docs`, `pnpm probe:surface-audit`, `pnpm verify --strict-warnings`
- 明确不做: 不修改 `vendor/dsh/`、不修改产品运行时源码。

## 验收标准

- AC1: `probes/e2e/cdp-harness.ts` 导出 `waitForCondition`，且 `tests/checks/e2e/wait-for-condition.test.ts` 覆盖即时命中、延迟命中、超时诊断、`diagnostics` 抛错不掩盖、`retryOnThrow` 语义及 `cockpit-shot.ts` 零内嵌 TS 注解回归检查。
- AC2: `probes/e2e/{session,page-replay,cockpit-shot}.ts` 移除盲睡并替换为真实 DOM/状态就绪轮询（无 DOM 变化的沉降 `<= 100ms` 且附注释），且 `cockpit-shot.ts` 修复全部 7 处非法内嵌 TS 注解。
- AC3: `AGENTS.md` `< 7600B`（`<= 100` 行），且 `pnpm test:page`、`pnpm test:docs`、`pnpm probe:surface-audit`、`pnpm verify --strict-warnings`（32/32）全部通过。

## Change map

- change_count: 1
- changes: `e2e-bounded-readiness-polling`
- why_this_many: Single `seam: tooling` change covering bounded readiness polling, the `cockpit-shot.ts` V8 syntax fix, and the `AGENTS.md` byte-budget nit.
- not_split_because: Tightly coupled E2E tooling hardening verified together by `test:page` + `verify --strict-warnings`.
- landing_order: 5

## 落地关联

- change: `e2e-bounded-readiness-polling` (archived 2026-12-27)
