# probes — observation and analysis (show)

> 面：show。**装**：产物是证据的入口——活组合与会话探针（`e2e/`、`session/`），以及只读分析仓库产物的 `analyze/`；红了只叫人来看，不拦变更。**不装**：会拦下变更的裁决（→ `checks/`）、写持久状态的动作（→ `tools/`；探针自己的截图/报告是证据，不算）、被 `pnpm test` runner 调度的测试（→ `tests/`）。例外：`dom-replay` 由 CI 直接消费，是 judge；helper 与 `session-log` re-export 是库，不是面。规则 = [surfaces](../docs/engineering/surfaces.md)。

Probes are not gates, with the one CI exception named above. They observe two
data sources: a live composition or session, and the repository's own artifacts.

- [e2e/](e2e/README.md) — browser and isolated-host probes plus shared helpers:
  **Drivers:** `journey.ts` walks named browser journeys over the
  Cases/Brief/Process/Settings pages; `session.ts` starts the dev GUI and Chrome, drives one
  turn through the composer, waits for a completed answer, and screenshots it;
  `page-replay.ts` opens an existing session and its Decision view with no
  prompt/model; `dsh-page.ts` mounts the pack in a real npm `dsh` and replays
  the Decision tab; `decision-signedin.ts` does the signed-in variant;
  `dom-replay.ts` renders the client documents in headless Chrome (this one runs
  in CI); `cockpit-shot.ts` captures one surface; `consistency.ts` audits disk `state.json`
  vs host projection readers; `inspector-dump.ts` (`pnpm probe:inspector`) exports
  a sanitized Cordis fiber/slot/service snapshot from a running `--inspector` DSH host.
  **Helpers:** `cdp-harness.ts` (reusable isolated-DSH + headless Chrome exploratory
  driver with Preview Notice dismissal, Cookie auth, viewport switching, and 4-in-1
  oracle snapshots), `preflight.ts`, `report.ts`. Read the directory
  README before picking one: they disagree about what they prove;

Two evidence rules apply to every probe. A run leaves **one** screenshot per
output path — the success shot or the failure shot, never both, so a stale
`*.failed.png` cannot sit beside a green run. And a claim that needs a real host
resolves the npm binary from `PATH` automatically (or accepts `--dsh-bin /path/to/dsh` / `DSH_BIN`), skipping the dev shell function defined by `source tools/dev/env.sh`;
- [session/](session/README.md) — `follow-probe.ts` (headless `session/follow` driver), `lead-turn-probe.ts` (RPC prompt), `session-trace-probe.ts` (raw zstd session log), shared `session-log.ts`.
- [analyze/](analyze/README.md) — read-only reports over repository
  and run artifacts, not a live session: the run-bundle audit (`runs.ts`), the
  multi-role trajectory diagnosis (`trajectory.ts`, over `--run` or a DSH `/export`
  `--zip`), the backlog intake (`backlog.ts`), the cold backlog lookup
  (`backlog-history.ts`, `pnpm backlog:history`), the archived-change audit
  (`archive.ts`), the rejected-route guardrail query (`rejected.ts`), the
  historical escape-rate analyzer (`escape-rate.ts`), the live dev incident snapshot (`dev-incident.ts`), and the model surface /
  KV-cache analyzer (`surface-audit.ts`). They back `pnpm backlog:status`,
  `pnpm probe:trajectory`, `pnpm probe:escape-rate`, `pnpm probe:dev-incident`, `pnpm probe:surface-audit`,
  `pnpm openspec:rejected`, and `pnpm openspec:audit` and print;
  `runs`/`trajectory`/`archive` exit 1 only under `--strict`, and `backlog` /
  `rejected` / `escape-rate` / `surface-audit` never fail cleanly. For the scenario-based troubleshooting
  workflow combining DSH native tools (`ui-trajectory`, `/export`,
  `inspector-profile`) with `trajectory.ts`, see
  [dev-environment](../docs/engineering/dev-environment.md#troubleshooting-with-dsh-native-tools-and-bizsim-probes).
- [eval/](eval/README.md) — `L3.5` DSH-native multi-agent stage-slice evaluation harness (`fixtures.ts`, `oracle.ts`, `stats.ts`, `run.ts`, `cases/`) built atop DSH Web host composition (`--from-default-profile web`), `@deepseek-ai/dsh-session-snapshot`, `@deepseek-ai/dsh-llm-replay`, `bsim check`, and `trajectory-diagnose` (`pnpm probe:eval -- --self-check` for keyless calibration; credentialed `pnpm probe:eval` skips cleanly with exit 0 when keys are absent).

A probe result is an observation, not a success claim.
