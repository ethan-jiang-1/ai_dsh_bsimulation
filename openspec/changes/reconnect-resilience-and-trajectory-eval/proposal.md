# Proposal: reconnect-resilience-and-trajectory-eval

## Why

Issue `07` (`#5` from `live-run-reliability-and-trust-ux`) closes the remaining reconnect resilience and continuous regression blind spots:
- In `brief.tsx`, `bindAttemptsRef` silently gave up after 3 failed polls when `noCase`, so transient WS/network drops exhausted attempts without auto-rebinding on reconnect or offering a calm recovery action.
- `trajectory-diagnose.ts` lacked automated smells for `T-035` (`outside-case-read`) and `T-036` (`tool-desc-language-drift`), requiring manual log sweeps.
- `probes/eval/cases/` lacked three high-risk slices: incomplete/image-PDF mixed materials, conflicting numbers with hard-constraint violation, and compacted `restricted` iteration-2 rerun continuation.

## 可观察断言

- 入口: 驾驶舱 `brief.tsx` 自动绑定与断线重连恢复、`pnpm probe:trajectory`、`pnpm probe:eval -- --self-check`
- 看到: 连接由 `false → true` 恢复时自动重置重试计数并重绑案件，连续失败时展示可恢复横幅（不影响空白新会话）且 `blocked`/`legacy` 不误显 `<AskOptions>`；轨迹诊断器对已知坏夹具稳定检出 `outside-case-read` 与 `tool-desc-language-drift`；3 组高危 L3.5 用例通过 `--self-check`（29/29）。
- 反例: 断网 3 次耗尽后重连永久停在空白死屏；空白新会话误弹报错横幅；`bsim` CLI 合法执行被 `outside-case-read` 误报；`en` 案件或已知坏夹具出现漏报或双报。

## What Changes

- Upgrade `brief.tsx` auto-binding to an explicit `BindState = 'idle' | 'binding' | 'bound' | 'failed'` state machine, hoist `wsConnected = useConnectionConnected()` to reset/rebind on `false → true`, add `BindFailedBanner` (`relink` + `openCases`), thread `onOpenCases` through `types.ts` and `registration.tsx`, and suppress `<AskOptions>` when `p.ask?.hitl?.type === 'blocked' || p.legacy` in `dossier-sections.tsx`.
- Add bilingual `brief.bindFailed.*` keys in `dictionaries-{zh,en}.ts` and whole-client regression suite `tests/contracts/dsh-whole-client-reconnect.vitest.ts`.
- Add `outside-case-read` (`T-035`, allowlisted and deduped against `source-tree-fishing`/`host-home-fishing`, exempting `BSIM_CLI_INVOCATION_RE`) and `tool-desc-language-drift` (`T-036`, `language === 'zh'` Lead sessions only) in `trajectory-diagnose.ts` with known-bad fixtures under `tests/fixtures/session/`.
- Add 3 high-risk L3.5 eval slices under `probes/eval/cases/` (`basis-incomplete-image-pdf-materials`, `basis-conflicting-numbers-hard-constraint`, `compact-restricted-rerun-iter2-basis`) and supporting fixture hooks in `probes/eval/fixtures.ts`.
- 明确不做：不改 `vendor/dsh/`（`R-001`）、不把浏览器 WS 塞进无头 `probes/eval`（`R-046`/`R-054`）、不以代理走查替代 `T-023` 真人 L4 验收、不伪造 `T-027` 实录工具调用轨迹。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: add explicit `idle | binding | bound | failed` case-binding reconnect state machine and calm recovery banner while suppressing `<AskOptions>` on `blocked`/`legacy`.
- `run/evidence`: add `outside-case-read` (`T-035`) and `tool-desc-language-drift` (`T-036`) trajectory smells with known-bad fixtures and 3 high-risk headless L3.5 eval slices.

## Impact

- Owner files: `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/contract/{types,dictionaries-zh,dictionaries-en}.ts`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `probes/eval/fixtures.ts`, `probes/eval/cases/{basis-incomplete-image-pdf-materials,basis-conflicting-numbers-hard-constraint,compact-restricted-rerun-iter2-basis}/case.json`, `tests/contracts/dsh-whole-client-reconnect.vitest.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/checks/eval/eval-self-check.test.ts`
- Compatibility: backward-compatible client props (`onOpenCases?`), additive trajectory smells, additive eval slices (`26 → 29`); `T-027` and `T-023` remain explicitly open/human-owned.
- Acceptance: `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm test:client:whole`, `pnpm probe:eval -- --self-check`, `pnpm verify --strict-warnings`

## Decomposition

- source_issue: `2026-12-26-07-reconnect-resilience-and-trajectory-eval`
- change_count: 1
- this_change: `reconnect-resilience-and-trajectory-eval`
- carried_issues: none
- why_this_many: single `standard` change spanning exactly 2 capabilities (`cockpit/workspace-ui`, `run/evidence`) within `R-049` budget while delivering 100% of AC1–AC4.
- not_split_because: both halves close Issue `07` (`#5`) reliability and continuous regression monitoring with non-overlapping files and one unified closeout verification.
- landing_order: `reconnect-resilience-and-trajectory-eval`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/decision/brief.tsx` and `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`
- seam: ui
- bounded question: Does reconnect recovery restore case binding without bothering blank sessions, and do new trajectory smells plus 3 high-risk eval slices catch known bad patterns with zero false positives on valid CLI/doc access?
- adjacent contracts: `cockpit/decision-ui`, `cockpit/projection`, `run/gates`
- evidence seam: `tests/contracts/dsh-whole-client-reconnect.vitest.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/checks/eval/eval-self-check.test.ts`, `pnpm probe:eval -- --self-check`
- not in scope: `vendor/dsh/` edits, headless browser WS injection, `T-027` live model recording, `T-023` human L4 walkthrough
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/reconnect-resilience-and-trajectory-eval`
- discovery entry: `brief.tsx` reconnect banner, `pnpm probe:trajectory`, `pnpm probe:eval -- --self-check`
- earliest capture layer: `tests/contracts/dsh-whole-client-reconnect.vitest.ts` + `tests/lib/evidence/trajectory-diagnose.spec.ts` + `pnpm probe:eval -- --self-check`
