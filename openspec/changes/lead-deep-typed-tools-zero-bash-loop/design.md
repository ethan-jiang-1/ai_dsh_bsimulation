# Design

## Context

- Touched planes: both (deterministic host runtime plane + model-visible Lead tool surface).
- Checked rejected: `R-003` (zero runtime npm deps in `packages/bizsim-pack`), `R-014` (4 worker presets zero `tool-bash`, zero `bizsim_*`), `R-019` (`bsim` CLI sole atomic writer of `state.json`), `R-054` (keyless runs never claim live model improvement; `BLOCKED`), `R-060` (no unapproved shell/write bypass), `R-062` (no unablated prompt/skill slimming), `R-063` (no new `round<N>-*` test files).
- Live model credentials: `DEEPSEEK_API_KEY` / `DSH_API_KEY` are unset locally; live eval (`pnpm probe:eval -- --track organic --repeat 3`) stays `BLOCKED`, and `tool-bash` stays mounted until `T-037`.

## Goals / Non-Goals

- Goal: Provide 3 domain-aggregated deep typed host tools (`bizsim_case`, `bizsim_project`, `bizsim_transition`) covering all Lead-facing governed `bsim` verbs via `execFile(process.execPath, [bsimCliPath, ...argv], { shell: false })`.
- Goal: Prove offline deterministically that a bound Lead session completes `init -> enter_case -> session -> decide(H0) -> basis(seed+write) -> calc -> panel(brief+tally) -> decide(H1/H2) -> brief(write+sync) -> check(brief/final/trace) -> advance(closed) -> present -> publish` with `0` `bash` calls.
- Goal: Wire observability, retry-breaker read-only classification, trajectory smell detection, and eval oracle minefields to the new tools, and register `T-037`.
- Non-goal: Do not expose 16 thin 1-to-1 wrappers, do not write `state.json` directly from host code (`R-019`), do not exempt mutating deep tools for viewers, do not unmount `tool-bash`, and do not retire `shell.ts`/`egress.ts` bash fences yet.

## Decisions

1. **Module split (`deep-tools.ts` leaf helper under `src/host/`)**: Keep `typed-tools.ts` focused on registry/visibility/guard wiring and inner-loop tools; place `bizsim_case`, `bizsim_project`, `bizsim_transition`, strict parameter decoding (`src/lib/decode.ts`), path containment, and `execFile(..., { shell: false })` CLI delegation in `packages/bizsim-pack/src/host/deep-tools.ts`.
2. **Authoritative cwd/run derivation**: Deep tools NEVER accept caller-supplied `workspace` or `runDir`. Workspace-level actions (`init`, `list`, `ingest`) derive `ws` from `fenceScopeOf(ctx, exec.agent).workspace` (or non-run `effectiveWorkingDirOf`). Case-level actions derive `runDir` from `activeLeadCaseDirOf(ctx, exec.agent)`.
3. **Human-only approval parity (`BUG-771`)**: `bizsim_project` `research.subcommand` strictly enumerates `['plan', 'record', 'accept']` (refusing `'approve'`), and `bizsim_transition` `decide.type` strictly enumerates `['frame_run', 'basis_authorize', 'review_route', 'block_disposition', 'candidate_selection', 'candidate_disposition']` (refusing `'research_approve'`). Model-facing error messages never tell the agent to run `bsim research approve`.
4. **Preserve `BIZSIM_TYPED_TOOL_NAMES` and mutant anchors**: Keep `BIZSIM_TYPED_TOOL_NAMES` as the 3 client-card inner-loop tools (`src/client/expert/tool-views.tsx`, `tool-parity.spec.ts:219`); export `BIZSIM_DEEP_TOOL_NAMES` and `BIZSIM_ALL_HOST_TOOL_NAMES` separately. Keep exact lines guarded by `M50`, `M53`, `M70`, `M71`, `M72`, `M73-M75`, and `M83`.
5. **Read-only classification & viewer guard**: `BIZSIM_HOST_TOOL_READONLY` whitelists `bizsim_case` (`list`, `digest`, `scaffold` when `write !== true`), `bizsim_project` (`basis_seed_sources`, `panel_brief`, `panel_tally` when `write !== true`), and `bizsim_transition` (`false`). `role-guard.ts` defers all 7 `BIZSIM_ALL_HOST_TOOL_NAMES` from its viewer blanket deny to `typed-tools.ts`'s guard so every BizSim host tool returns `BIZSIM_TOOL_ROLE_DENIED` uniformly for viewers.
6. **Observability & oracle parity**: Extend `tool-trace-rules.ts` `argPathsOf`, `trajectory-diagnose.ts` (`findOutsideCaseReadTarget`, `detectSessionSmells`), and `probes/eval/oracle.ts` (`isPublishCall`, `referencesOracleAnswers`, `argPathsOf`, `extractGateAttemptStats`).
7. **Resident budget safety**: Replace only line 32 of `presets/lead/preset.patch.yml` concisely (net ~+32 B inside 92 B `totals.patchBytes` headroom), keeping `tool-bash` mounted and avoiding internal rule/trigger IDs in shipped carriers.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `typed-tools` `bizsim_case` (`init`/`list`/`ingest`) | 缺 `workspace` / 缺 `agent` → 隐藏并 `BIZSIM_TOOL_ROLE_DENIED` | 未知 `action`、非法参数、前导 `-` 位置参数 → 拒绝不落盘 | `origin: 'subagent'`（含伪造 `agentPreset: 'lead'`）或 viewer → 隐藏并 `BIZSIM_TOOL_ROLE_DENIED` | 0-case 空工作区非 viewer Lead → 可见且可执行 `init`/`list`/`ingest` | 同 session 建案后经 `bizsim_enter_case` 升至 6 工具；新 session 需重新绑定 | 失败不写 `state.json`；`list` 豁免 `toolStreak`，`init`/`ingest` 计入熔断 |
| `typed-tools` `bizsim_case` (`session`/`scaffold`/`digest`) / `bizsim_project` / `bizsim_transition` | 未绑定案件 → 隐藏并 `BIZSIM_TOOL_ROLE_DENIED` | 未知 `action`、非法枚举、缺必填字段、`research.approve` 或 `decide.type=research_approve` → fail-closed 拒绝 | 4 个 worker preset、`subagent`、viewer、他案拥有者 → 隐藏并 `BIZSIM_TOOL_ROLE_DENIED` | 已绑定活跃 Lead 案件 → 可见并按 `shell: false` 委派 `bsim` CLI | 绑定后同 session 可见；新 session 对已绑定他案拒绝 | 失败不改 `state.json`；`digest`/只读预览豁免，写动作计入 `toolStreak` |
| `deep-tools` path containment (`bp`/`inbox`/`source`/`file`) | 未传可选路径 → 放行 | 空串、`..` 越界、绝对路径在允许根外、前导 `-` → fail-closed 拒绝 | 旧工作区或父目录路径 → 拒绝 | 工作区/案件/附件库内规范真实路径 → 放行 | 跨 session 不共享临时豁免 | 拒绝无副作用，可修正路径重试 |
| `role-guard` viewer deferral (`HOST_TYPED_TOOL_NAMES`) | 非 viewer → 走常规 `evaluateLeadBoundary` | 无 `sessionId` → 按普通路径走 `typed-tools` 守卫 | viewer 会话直调任意 7 个 `bizsim_*` → 转交 `typed-tools` 守卫返回 `BIZSIM_TOOL_ROLE_DENIED` | 非 viewer Lead → 仅放行通过 `typed-tools` 守卫的合法动作 | view 状态按 session 隔离 | 拒绝无副作用 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `deep-tools` path containment | 解析 `realpath`/逐级 `lstat`；指向工作区/案件/附件库外的 symlink 拒绝 | 目标路径不可读或非普通文件/目录 → CLI/预检 fail-closed 返回错误，不改 `state.json` |
| `typed-tools` visibility & guard | symlinked 案件目录由 `activeLeadCaseDirOf` 拒绝隐藏 | `agentPresets` / `workspace` 抛错 → `try/catch` fail-closed 隐藏工具 |

## Alternatives

- 16 thin 1-to-1 tools: rejected (bloats tool schemas and model selection overhead).
- Direct host writes to `state.json`: rejected (violates `R-019` and `CHARTER.md` §2 single-writer contract).
- Unmounting `@deepseek-ai/dsh-tool-bash` immediately: rejected (violates `R-054` without credentialed `repeat >= 3` live eval; gated by `T-037`).
- Promote to openspec/rejected/: no (reuses existing `R-003`, `R-014`, `R-019`, `R-054`)

## Risks / Trade-offs

- Exposing `bizsim_case` on empty workspaces adds 1 tool to unbound Lead sessions; existing tests pinning `['bizsim_enter_case']` must be updated explicitly to expect `['bizsim_case', 'bizsim_enter_case']`.
- `totals.patchBytes` only has 92 B headroom; concise wording swap in `presets/lead/preset.patch.yml` keeps it under ceiling.
- Subprocess CLI calls take ~100ms per mutating verb vs in-process calls, which is negligible relative to LLM turns and preserves the exact single-writer `bsim` contract (`R-019`).

## Migration Plan

none (additive Lead tools; `tool-bash` and `BIZSIM_TYPED_TOOL_NAMES` stay unchanged until `T-037`)
