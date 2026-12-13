# Design

## Context

- Checked rejected: `R-030`..`R-058`（`repo`）、`R-014`..`R-018`（`agent`）、`R-037`..`R-046`（`cockpit`）— 全部检查并遵守，无突破或重启禁区。
- Touched planes: deterministic software plane（`checks/`、`tools/build/`、`src/client/`、`.nvmrc`）+ model-visible agent plane（`presets/lead/preset.patch.yml`）。

## Goals / Non-Goals

- Goals:
  1. 消除 5 处 `jscpd` 代码克隆并将 `dup` 注册为 `GATE_LIST` 正式门禁（含红测试与 `gate-red-proofs.json`），让 `CHARTER.md` §15 与 CI/本地门禁一致。
  2. 补齐根 `.nvmrc`（`24.23.0`）并在 `docs/engineering/repo-hygiene.md` 与 `AGENTS.md` 对齐冷启动路径。
  3. 支持 `verify -- --no-write` 与 `typecheck -- --no-write` 零写盘只读检查。
  4. 为 `presets/lead/preset.patch.yml` 留出安全字节裕量，同步重录 `snapshots/surface/assembled.json`；清理 `runtime/` 孤儿；精确化 `docs/engineering/testing.md` Rung 5 描述。
- Non-Goals: 不触碰只读 `vendor/dsh/`，不伪造 L4/live 模型录制。

## Decisions

1. **消重方式**：
   - `checks/gates/openspec.ts` 与 `checks/gates/static-shapes.ts` 复用已有 `checks/gates/lib.ts#spawnCommandAsync`，不再手写 `spawn` 缓冲样板；
   - `checks/gates/static-shapes.ts` 抽取 `prepareStaticShapeRun` 供同步/异步双入口共用；
   - `tools/build/pack.ts` 使用 `node:util#promisify(execFile)`（带 `maxBuffer: 16 * 1024 * 1024`），保持 `tools/` 不反向依赖 `checks/`；
   - `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx` 抽取共享对象 `briefFinalLinkProps` 并展开传入 `<FinalLink {...briefFinalLinkProps} />`，消除两处完全一致的 `<FinalLink ... />` JSX 块。
2. **`dup` 门禁注册**：新建 `checks/gates/dup.ts`，通过 `process.execPath` 直接调用 `node_modules/jscpd/run-jscpd.js`（复用 `.jscpd.json` 与 `DUP_TARGETS`，和 `package.json#dup` 同源），注册进 `GATE_LIST` / `ASYNC_TWINS` 与 `COMMIT_SKIP_GATES`（保持 `pre-commit < 2s`，`verify:fast` / `verify` / `pre-push` / CI 全跑；耗时 ~80ms）。
3. **`.nvmrc` 与 `--no-write`**：根 `.nvmrc` 内容 `24.23.0`，登记入 `docs/engineering/repo-hygiene.md`（`human:2026-12-13`）；`verify.ts` / `typecheck.ts` 传 `--no-write` 时跳过写入 `runtime/reports/verify/` 与 `runtime/cache/`。
4. **Preset 裕量**：在保持 `presets.spec.ts` 与 `executive-language.spec.ts` 所有行为与正则前提下，压缩 `presets/lead/preset.patch.yml` `persona.prefix` 重复标点与冗余措辞，然后用 `tsx checks/release/profile-smoke.ts --record-surface` 刷新 `snapshots/surface/assembled.json`。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | 不变 | `brief-not-ready.tsx` 抽取共享 `briefFinalLinkProps` 保持相同渲染与 `FinalLink` 交互 | 不变 | 不变 | 不变 |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-test-runtime` + `@deepseek-ai/dsh-client-ui-slots` | `TestClient.start` / `SlotRegistry` / `dsh-whole-client` | 仅在 `brief-not-ready.tsx` 内复用 `briefFinalLinkProps`，零改变 DOM/ARIA/props |

- [x] Failure & degraded error paths (`unreadable:brief` / missing `FINAL.md`) verified via `whole-client` + `cockpit-client.spec.ts`
- [x] Rapid double-click / race concurrency unchanged (no new async state)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (`probes/e2e/dom-replay.ts`)
- [x] Keyboard Enter / Escape focus retention unchanged

## Alternatives

- 放弃方案：放宽 `.jscpd.json` 阈值或添加 `jscpd:ignore`（被 `static-shapes.ts` 与 `R-053` 反松动原则否定）。
- Promote to openspec/rejected/: no (局部质量重构，不涉及新的持久架构禁区)

## Risks / Trade-offs

- 改动 `presets/lead/preset.patch.yml` 会使 `surface-source` 立即变红，必须同变更执行 `tsx checks/release/profile-smoke.ts --record-surface` 重录 `snapshots/surface/assembled.json` 并通过 `pack-install` 验证。

## Migration Plan

none

## Open Questions

none
